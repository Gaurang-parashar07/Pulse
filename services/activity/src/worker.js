const mongoose = require('mongoose');
const Redis = require('ioredis');
const amqp = require('amqplib');

const EXCHANGE = 'music.events';
const QUEUE = 'activity.song_played';
const DLX = 'music.events.dlx';
const DLQ = 'activity.song_played.dead';
const NOW_PLAYING_TTL = 300;

const redis = new Redis(process.env.REDIS_URL);

const History = mongoose.model(
  'History',
  new mongoose.Schema({
    userId: { type: String, required: true, index: true },
    trackId: { type: String, required: true },
    playedAt: { type: Date, required: true },
  })
);

async function startConsumer() {
  try {
    const conn = await amqp.connect(process.env.RABBITMQ_URL);
    conn.on('error', (err) => console.error('rabbit error:', err.message));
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
        const event = JSON.parse(msg.content.toString());
        const value = JSON.stringify({ trackId: event.trackId, playedAt: event.playedAt });
        await History.create({
          userId: event.userId,
          trackId: event.trackId,
          playedAt: event.playedAt,
        });
        await redis
          .multi()
          .set(`nowplaying:${event.userId}`, value, 'EX', NOW_PLAYING_TTL)
          .set(`lastplayed:${event.userId}`, value)
          .exec();
        ch.ack(msg);
      } catch (err) {
        console.error('failed to process event, sending to dead-letter queue:', err.message);
        ch.nack(msg, false, false);
      }
    });

    console.log('activity consumer started');
  } catch (err) {
    console.error('rabbit connect failed:', err.message);
    setTimeout(startConsumer, 3000);
  }
}

mongoose
  .connect(process.env.ACTIVITY_MONGO_URI || process.env.MONGO_URI)
  .then(startConsumer)
  .catch((err) => {
    console.error('activity worker startup failed', err);
    process.exit(1);
  });
