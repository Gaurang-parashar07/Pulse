const os = require('os');
const express = require('express');
const amqp = require('amqplib');
const { requireAuth, wrap, errorHandler } = require('./middleware');

const PORT = process.env.PORT || 3005;
const EXCHANGE = 'music.events';

// Vercel Functions use short-lived processes. Publishing opens a connection per request
// and closes it immediately instead of maintaining a persistent worker connection.
async function publishEvent(event) {
  if (!process.env.RABBITMQ_URL) return false;
  const conn = await amqp.connect(process.env.RABBITMQ_URL);
  try {
    const channel = await conn.createConfirmChannel();
    await channel.assertExchange(EXCHANGE, 'topic', { durable: true });
    channel.publish(EXCHANGE, 'song.played', Buffer.from(JSON.stringify(event)), {
      persistent: true,
      contentType: 'application/json',
    });
    await channel.waitForConfirms();
    return true;
  } finally {
    await conn.close().catch(() => {});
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

app.get('/health', (req, res) =>
  res.json({ status: 'ok', service: 'playback', instance: os.hostname() })
);

// The client calls this when a song starts. We only publish the event and return right away.
app.post('/api/playback/play', requireAuth, wrap(async (req, res) => {
  const { trackId } = req.body;
  if (!trackId) return res.status(400).json({ error: 'trackId is required' });

  const event = { userId: req.user.id, trackId: String(trackId), playedAt: new Date().toISOString() };
  const queued = await publishEvent(event);
  res.status(202).json(queued ? { queued: true } : { queued: false, skipped: true });
}));

app.use(errorHandler);

module.exports = app;

if (require.main === module && !process.env.VERCEL) {
  app.listen(PORT, () => console.log(`playback listening on ${PORT} (${os.hostname()})`));
}
