const os = require('os');
const express = require('express');
const amqp = require('amqplib');
const { requireAuth, wrap, errorHandler } = require('./middleware');

const PORT = process.env.PORT || 3005;
const EXCHANGE = 'music.events';

// Vercel Functions use short-lived processes. Publishing opens a connection per request
// and closes it immediately instead of maintaining a persistent worker connection.
async function publishEvent(event) {
  if (!process.env.RABBITMQ_URL) throw new Error('RABBITMQ_URL is not configured');
  const conn = await amqp.connect(process.env.RABBITMQ_URL);
  try {
    const channel = await conn.createConfirmChannel();
    await channel.assertExchange(EXCHANGE, 'topic', { durable: true });
    channel.publish(EXCHANGE, 'song.played', Buffer.from(JSON.stringify(event)), {
      persistent: true,
      contentType: 'application/json',
    });
    await channel.waitForConfirms();
  } finally {
    await conn.close().catch(() => {});
  }
}

const app = express();
app.use(express.json());

app.get('/health', (req, res) =>
  res.json({ status: 'ok', service: 'playback', instance: os.hostname() })
);

// The client calls this when a song starts. We only publish the event and return right away.
app.post('/api/playback/play', requireAuth, wrap(async (req, res) => {
  const { trackId } = req.body;
  if (!trackId) return res.status(400).json({ error: 'trackId is required' });

  const event = { userId: req.user.id, trackId: String(trackId), playedAt: new Date().toISOString() };
  await publishEvent(event);
  res.status(202).json({ queued: true });
}));

app.use(errorHandler);

app.listen(PORT, () => console.log(`playback listening on ${PORT} (${os.hostname()})`));
