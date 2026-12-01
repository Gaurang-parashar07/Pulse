const os = require('os');
const express = require('express');
const amqp = require('amqplib');
const { requireAuth, wrap, errorHandler } = require('./middleware');

const PORT = process.env.PORT || 3005;
const EXCHANGE = 'music.events';

let channel = null;

// Connect to RabbitMQ and reconnect automatically if the connection drops.
async function connectRabbit() {
  try {
    const conn = await amqp.connect(process.env.RABBITMQ_URL);
    conn.on('error', (e) => console.error('rabbit error:', e.message));
    conn.on('close', () => {
      channel = null;
      console.warn('rabbit connection closed, retrying in 3s');
      setTimeout(connectRabbit, 3000);
    });
    channel = await conn.createConfirmChannel();
    await channel.assertExchange(EXCHANGE, 'topic', { durable: true });
    console.log('rabbit connected');
  } catch (e) {
    console.error('rabbit connect failed:', e.message);
    setTimeout(connectRabbit, 3000);
  }
}

const app = express();
app.use(express.json());

app.get('/health', (req, res) =>
  res.json({ status: 'ok', service: 'playback', instance: os.hostname(), rabbit: !!channel })
);

// The client calls this when a song starts. We only publish the event and return right away.
app.post('/api/playback/play', requireAuth, wrap(async (req, res) => {
  const { trackId } = req.body;
  if (!trackId) return res.status(400).json({ error: 'trackId is required' });
  if (!channel) return res.status(503).json({ error: 'event bus unavailable, try again' });

  const event = { userId: req.user.id, trackId: String(trackId), playedAt: new Date().toISOString() };
  channel.publish(EXCHANGE, 'song.played', Buffer.from(JSON.stringify(event)), {
    persistent: true,
    contentType: 'application/json',
  });
  res.status(202).json({ queued: true });
}));

app.use(errorHandler);

connectRabbit();
app.listen(PORT, () => console.log(`playback listening on ${PORT} (${os.hostname()})`));
