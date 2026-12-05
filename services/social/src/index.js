const os = require('os');
const express = require('express');
const mongoose = require('mongoose');
const Redis = require('ioredis');
const { requireAuth, wrap, errorHandler } = require('./middleware');

const PORT = process.env.PORT || 3003;
const MONGO_URI = process.env.SOCIAL_MONGO_URI || process.env.MONGO_URI;

const redis = process.env.REDIS_URL
  ? new Redis(process.env.REDIS_URL, { maxRetriesPerRequest: 1, connectTimeout: 3000, lazyConnect: true })
  : null;
if (redis) redis.on('error', (err) => console.warn('social redis error:', err.message));

let dbPromise = null;
async function connectDb() {
  if (mongoose.connection.readyState === 1) return;
  if (!MONGO_URI) throw new Error('SOCIAL_MONGO_URI or MONGO_URI is not configured');
  if (!dbPromise) {
    dbPromise = mongoose.connect(MONGO_URI).catch((err) => {
      dbPromise = null;
      throw err;
    });
  }
  await dbPromise;
}

const followSchema = new mongoose.Schema(
  {
    follower: { type: String, required: true, index: true },
    following: { type: String, required: true, index: true },
  },
  { timestamps: true }
);
followSchema.index({ follower: 1, following: 1 }, { unique: true });
const Follow = mongoose.model('Follow', followSchema);

// Mutuals = people I follow who also follow me. Cached in Redis for 60s when available.
async function mutualsOf(userId) {
  const key = `mutuals:${userId}`;
  if (redis) {
    try {
      const cached = await redis.get(key);
      if (cached) return JSON.parse(cached);
    } catch { /* fall back to Mongo */ }
  }

  const following = await Follow.find({ follower: userId }).distinct('following');
  const mutuals = following.length
    ? await Follow.find({ follower: { $in: following }, following: userId }).distinct('follower')
    : [];
  if (redis) {
    await redis.set(key, JSON.stringify(mutuals), 'EX', 60).catch(() => {});
  }
  return mutuals;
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
    console.error('social db error:', err.message);
    res.status(503).json({ error: 'database unavailable', detail: err.message });
  }
});

app.get('/health', (req, res) =>
  res.json({ status: 'ok', service: 'social', instance: os.hostname(), db: mongoose.connection.readyState === 1 })
);

app.post('/api/social/follow/:userId', requireAuth, wrap(async (req, res) => {
  const me = req.user.id;
  const target = req.params.userId;
  if (me === target) return res.status(400).json({ error: 'you cannot follow yourself' });
  await Follow.updateOne({ follower: me, following: target }, { $setOnInsert: {} }, { upsert: true });
  if (redis) await redis.del(`mutuals:${me}`, `mutuals:${target}`).catch(() => {});
  res.status(201).json({ following: target });
}));

app.delete('/api/social/follow/:userId', requireAuth, wrap(async (req, res) => {
  const me = req.user.id;
  const target = req.params.userId;
  await Follow.deleteOne({ follower: me, following: target });
  if (redis) await redis.del(`mutuals:${me}`, `mutuals:${target}`).catch(() => {});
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

module.exports = app;

if (require.main === module && !process.env.VERCEL) {
  connectDb()
    .then(() => app.listen(PORT, () => console.log(`social listening on ${PORT} (${os.hostname()})`)))
    .catch((err) => { console.error('startup failed', err); process.exit(1); });
}
