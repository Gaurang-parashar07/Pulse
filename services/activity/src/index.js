const os = require('os');
const express = require('express');
const mongoose = require('mongoose');
const Redis = require('ioredis');
const amqp = require('amqplib');
const { requireAuth, wrap, errorHandler } = require('./middleware');

const PORT = process.env.PORT || 3006;
const EXCHANGE = 'music.events';
const QUEUE = 'activity.song_played';
const DLX = 'music.events.dlx';
const DLQ = 'activity.song_played.dead';
const NOW_PLAYING_TTL = 300; // seconds, "now playing" disappears if no new song arrives
const SOCIAL_URL = process.env.SOCIAL_URL || 'http://social:3003';

const redis = new Redis(process.env.REDIS_URL);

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
        await redis
          .multi()
          .set(`nowplaying:${e.userId}`, value, 'EX', NOW_PLAYING_TTL)
          .set(`lastplayed:${e.userId}`, value)
          .exec();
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
app.use(express.json());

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
}));

app.get('/api/activity/history/me', requireAuth, wrap(async (req, res) => {
  res.json(await History.find({ userId: req.user.id }).sort({ playedAt: -1 }).limit(20));
}));

app.use(errorHandler);

mongoose
  .connect(process.env.ACTIVITY_MONGO_URI || process.env.MONGO_URI)
  .then(() => {
    if (process.env.ACTIVITY_WORKER_ENABLED === 'true') startConsumer();
    app.listen(PORT, () => console.log(`activity listening on ${PORT} (${os.hostname()})`));
  })
  .catch((err) => { console.error('startup failed', err); process.exit(1); });
