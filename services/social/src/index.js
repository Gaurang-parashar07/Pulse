const os = require('os');
const express = require('express');
const mongoose = require('mongoose');
const Redis = require('ioredis');
const { requireAuth, wrap, errorHandler } = require('./middleware');

const PORT = process.env.PORT || 3003;
const redis = new Redis(process.env.REDIS_URL);

const followSchema = new mongoose.Schema(
  {
    follower: { type: String, required: true, index: true },
    following: { type: String, required: true, index: true },
  },
  { timestamps: true }
);
followSchema.index({ follower: 1, following: 1 }, { unique: true });
const Follow = mongoose.model('Follow', followSchema);

// Mutuals = people I follow who also follow me. Cached in Redis for 60s.
async function mutualsOf(userId) {
  const key = `mutuals:${userId}`;
  const cached = await redis.get(key);
  if (cached) return JSON.parse(cached);

  const following = await Follow.find({ follower: userId }).distinct('following');
  const mutuals = following.length
    ? await Follow.find({ follower: { $in: following }, following: userId }).distinct('follower')
    : [];
  await redis.set(key, JSON.stringify(mutuals), 'EX', 60);
  return mutuals;
}

const app = express();
app.use(express.json());

app.get('/health', (req, res) =>
  res.json({ status: 'ok', service: 'social', instance: os.hostname(), db: mongoose.connection.readyState === 1 })
);

app.post('/api/social/follow/:userId', requireAuth, wrap(async (req, res) => {
  const me = req.user.id;
  const target = req.params.userId;
  if (me === target) return res.status(400).json({ error: 'you cannot follow yourself' });
  await Follow.updateOne({ follower: me, following: target }, { $setOnInsert: {} }, { upsert: true });
  await redis.del(`mutuals:${me}`, `mutuals:${target}`);
  res.status(201).json({ following: target });
}));

app.delete('/api/social/follow/:userId', requireAuth, wrap(async (req, res) => {
  const me = req.user.id;
  const target = req.params.userId;
  await Follow.deleteOne({ follower: me, following: target });
  await redis.del(`mutuals:${me}`, `mutuals:${target}`);
  res.json({ unfollowed: target });
}));

app.get('/api/social/mutuals', requireAuth, wrap(async (req, res) => {
  res.json({ mutuals: await mutualsOf(req.user.id) });
}));

// Used by the Profile service for the "connections" numbers
app.get('/api/social/users/:id/counts', requireAuth, wrap(async (req, res) => {
  const id = req.params.id;
  const [followers, following, mutuals] = await Promise.all([
    Follow.countDocuments({ following: id }),
    Follow.countDocuments({ follower: id }),
    mutualsOf(id),
  ]);
  res.json({ followers, following, mutuals: mutuals.length });
}));

app.use(errorHandler);

mongoose
  .connect(process.env.SOCIAL_MONGO_URI || process.env.MONGO_URI)
  .then(() => app.listen(PORT, () => console.log(`social listening on ${PORT} (${os.hostname()})`)))
  .catch((err) => { console.error('startup failed', err); process.exit(1); });
