const os = require('os');
const express = require('express');
const mongoose = require('mongoose');
const Redis = require('ioredis');
const amqp = require('amqplib');
const { requireAuth, wrap, errorHandler } = require('./middleware');

const PORT = process.env.PORT || 3006;
const MONGO_URI = process.env.ACTIVITY_MONGO_URI || process.env.MONGO_URI;
const EXCHANGE = 'music.events';
const QUEUE = 'activity.song_played';
const DLX = 'music.events.dlx';
const DLQ = 'activity.song_played.dead';
const NOW_PLAYING_TTL = 300; // seconds, "now playing" disappears if no new song arrives
const SOCIAL_URL = (process.env.SOCIAL_URL || 'http://social:3003').replace(/\/$/, '');

const redis = process.env.REDIS_URL
  ? new Redis(process.env.REDIS_URL, { maxRetriesPerRequest: 1, connectTimeout: 3000, lazyConnect: true })
  : null;
if (redis) redis.on('error', (err) => console.warn('activity redis error:', err.message));

let dbPromise = null;
async function connectDb() {
  if (mongoose.connection.readyState === 1) return;
  if (!MONGO_URI) throw new Error('ACTIVITY_MONGO_URI or MONGO_URI is not configured');
  if (!dbPromise) {
    dbPromise = mongoose.connect(MONGO_URI).catch((err) => {
      dbPromise = null;
      throw err;
    });
  }
  await dbPromise;
}

const History = mongoose.model(
  'History',
  new mongoose.Schema({
    userId: { type: String, required: true, index: true },
    trackId: { type: String, required: true },
    playedAt: { type: Date, required: true },
  })
);

// Consume song.played events. All Activity replicas share one queue, so each event is handled once.
async function startConsumer() {
  try {
    const conn = await amqp.connect(process.env.RABBITMQ_URL);
    conn.on('error', (e) => console.error('rabbit error:', e.message));
    conn.on('close', () => {
      console.warn('rabbit connection closed, retrying in 3s');
      setTimeout(startConsumer, 3000);
    });
    const ch = await conn.createChannel();

    await ch.assertExchange(EXCHANGE, 'topic', { durable: true });
    await ch.assertExchange(DLX, 'fanout', { durable: true });
    await ch.assertQueue(DLQ, { durable: true });
    await ch.bindQueue(DLQ, DLX, '');
    await ch.assertQueue(QUEUE, { durable: true, arguments: { 'x-dead-letter-exchange': DLX } });
    await ch.bindQueue(QUEUE, EXCHANGE, 'song.played');
    ch.prefetch(10);

    await ch.consume(QUEUE, async (msg) => {
      if (!msg) return;
      try {
        const e = JSON.parse(msg.content.toString());
        const value = JSON.stringify({ trackId: e.trackId, playedAt: e.playedAt });
        await History.create({ userId: e.userId, trackId: e.trackId, playedAt: e.playedAt });
        if (redis) {
          await redis
            .multi()
            .set(`nowplaying:${e.userId}`, value, 'EX', NOW_PLAYING_TTL)
            .set(`lastplayed:${e.userId}`, value)
            .exec();
        }
        ch.ack(msg);
      } catch (err) {
        console.error('failed to process event, sending to dead-letter queue:', err.message);
        ch.nack(msg, false, false); // goes to DLQ instead of looping forever
      }
    });
    console.log('activity consumer started');
  } catch (e) {
    console.error('rabbit connect failed:', e.message);
    setTimeout(startConsumer, 3000);
  }
}

const app = express();
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', req.headers.origin || '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});
app.use(express.json());
app.use(async (req, res, next) => {
  if (req.path === '/health') return next();
  try {
    await connectDb();
    next();
  } catch (err) {
    console.error('activity db error:', err.message);
    res.status(503).json({ error: 'database unavailable', detail: err.message });
  }
});

app.get('/health', (req, res) =>
  res.json({ status: 'ok', service: 'activity', instance: os.hostname(), db: mongoose.connection.readyState === 1 })
);

// What are my mutuals listening to? Reads only Redis, so it is fast.
app.get('/api/activity/mutuals', requireAuth, wrap(async (req, res) => {
  const r = await fetch(`${SOCIAL_URL}/api/social/mutuals`, {
    headers: { authorization: req.headers.authorization },
  });
  if (!r.ok) return res.status(502).json({ error: 'social service unavailable' });
  const { mutuals } = await r.json();
  if (!mutuals.length) return res.json([]);
  if (!redis) {
    return res.json(mutuals.map((userId) => ({ userId, nowPlaying: null, lastPlayed: null })));
  }

  try {
    const [now, last] = await Promise.all([
      redis.mget(mutuals.map((id) => `nowplaying:${id}`)),
      redis.mget(mutuals.map((id) => `lastplayed:${id}`)),
    ]);
    res.json(
      mutuals.map((userId, i) => ({
        userId,
        nowPlaying: now[i] ? JSON.parse(now[i]) : null,
        lastPlayed: last[i] ? JSON.parse(last[i]) : null,
      }))
    );
  } catch {
    res.json(mutuals.map((userId) => ({ userId, nowPlaying: null, lastPlayed: null })));
  }
}));

app.get('/api/activity/history/me', requireAuth, wrap(async (req, res) => {
  res.json(await History.find({ userId: req.user.id }).sort({ playedAt: -1 }).limit(20));
}));

app.use(errorHandler);

module.exports = app;

if (require.main === module && !process.env.VERCEL) {
  connectDb()
    .then(() => {
      if (process.env.ACTIVITY_WORKER_ENABLED === 'true') startConsumer();
      app.listen(PORT, () => console.log(`activity listening on ${PORT} (${os.hostname()})`));
    })
    .catch((err) => { console.error('startup failed', err); process.exit(1); });
}
