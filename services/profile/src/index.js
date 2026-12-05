const os = require('os');
const express = require('express');
const mongoose = require('mongoose');
const Redis = require('ioredis');
const { requireAuth, wrap, errorHandler } = require('./middleware');

const PORT = process.env.PORT || 3004;
const MONGO_URI = process.env.PROFILE_MONGO_URI || process.env.MONGO_URI;
const MUSIC_URL = (process.env.MUSIC_URL || 'http://music:3002').replace(/\/$/, '');
const SOCIAL_URL = (process.env.SOCIAL_URL || 'http://social:3003').replace(/\/$/, '');

const redis = process.env.REDIS_URL
  ? new Redis(process.env.REDIS_URL, { maxRetriesPerRequest: 1, connectTimeout: 3000, lazyConnect: true })
  : null;
if (redis) redis.on('error', (err) => console.warn('profile redis error:', err.message));

let dbPromise = null;
async function connectDb() {
  if (mongoose.connection.readyState === 1) return;
  if (!MONGO_URI) throw new Error('PROFILE_MONGO_URI or MONGO_URI is not configured');
  if (!dbPromise) {
    dbPromise = mongoose.connect(MONGO_URI).catch((err) => {
      dbPromise = null;
      throw err;
    });
  }
  await dbPromise;
}

const Profile = mongoose.model(
  'Profile',
  new mongoose.Schema(
    {
      userId: { type: String, required: true, unique: true },
      displayName: String,
      avatarUrl: String,
      bio: { type: String, maxlength: 300 },
    },
    { timestamps: true }
  )
);

const likeSchema = new mongoose.Schema(
  { userId: { type: String, required: true }, trackId: { type: String, required: true } },
  { timestamps: true }
);
likeSchema.index({ userId: 1, trackId: 1 }, { unique: true });
const Like = mongoose.model('Like', likeSchema);

const Playlist = mongoose.model(
  'Playlist',
  new mongoose.Schema(
    {
      ownerId: { type: String, required: true, index: true },
      name: { type: String, required: true, trim: true },
      isPublic: { type: Boolean, default: false },
      tracks: [{ trackId: String, addedAt: { type: Date, default: Date.now }, _id: false }],
    },
    { timestamps: true }
  )
);

// ---- calls to other services (Docker DNS locally or Vercel Service Bindings in prod) ----
async function fetchTracks(ids, authHeader) {
  if (!ids.length) return [];
  try {
    const r = await fetch(`${MUSIC_URL}/api/music/tracks?ids=${ids.join(',')}`, {
      headers: { authorization: authHeader || '' },
    });
    return r.ok ? await r.json() : [];
  } catch {
    return [];
  }
}

async function connectionCounts(userId, authHeader) {
  const key = `profile:counts:${userId}`;
  if (redis) {
    try {
      const cached = await redis.get(key);
      if (cached) return JSON.parse(cached);
    } catch { /* ignore redis errors */ }
  }
  try {
    const r = await fetch(`${SOCIAL_URL}/api/social/users/${userId}/counts`, {
      headers: { authorization: authHeader || '' },
    });
    if (!r.ok) return null;
    const counts = await r.json();
    if (redis) await redis.set(key, JSON.stringify(counts), 'EX', 60).catch(() => {});
    return counts;
  } catch {
    return null; // Social is down: profile still loads, just without counts
  }
}

// keep order of ids and attach full track data
const withTracks = (ids, tracks) => {
  const byId = new Map(tracks.map((t) => [String(t._id), t]));
  return ids.map((id) => byId.get(id)).filter(Boolean);
};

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
    console.error('profile db error:', err.message);
    res.status(503).json({ error: 'database unavailable', detail: err.message });
  }
});

app.get('/health', (req, res) =>
  res.json({ status: 'ok', service: 'profile', instance: os.hostname(), db: mongoose.connection.readyState === 1 })
);

// ---- profile ----
async function buildProfile(userId, req, isMe) {
  const profile = isMe
    ? await Profile.findOneAndUpdate(
        { userId },
        { $setOnInsert: { userId, displayName: req.user.username } }, // created on first request
        { upsert: true, new: true }
      )
    : await Profile.findOne({ userId });
  const [connections, likedCount, playlistCount] = await Promise.all([
    connectionCounts(userId, req.headers.authorization),
    Like.countDocuments({ userId }),
    Playlist.countDocuments(isMe ? { ownerId: userId } : { ownerId: userId, isPublic: true }),
  ]);
  return { profile: profile || { userId, displayName: null }, connections, likedCount, playlistCount };
}

app.get('/api/profile/me', requireAuth, wrap(async (req, res) => {
  res.json(await buildProfile(req.user.id, req, true));
}));

app.put('/api/profile/me', requireAuth, wrap(async (req, res) => {
  const { displayName, avatarUrl, bio } = req.body;
  const profile = await Profile.findOneAndUpdate(
    { userId: req.user.id },
    { $set: { displayName, avatarUrl, bio } },
    { upsert: true, new: true, runValidators: true }
  );
  res.json(profile);
}));

// ---- liked songs (own tab) ----
app.get('/api/profile/me/liked', requireAuth, wrap(async (req, res) => {
  const likes = await Like.find({ userId: req.user.id }).sort({ createdAt: -1 }).limit(200);
  const ids = likes.map((l) => l.trackId);
  res.json({ count: ids.length, tracks: withTracks(ids, await fetchTracks(ids, req.headers.authorization)) });
}));

app.post('/api/profile/likes/:trackId', requireAuth, wrap(async (req, res) => {
  await Like.updateOne(
    { userId: req.user.id, trackId: req.params.trackId },
    { $setOnInsert: {} },
    { upsert: true }
  );
  res.status(201).json({ liked: req.params.trackId });
}));

app.delete('/api/profile/likes/:trackId', requireAuth, wrap(async (req, res) => {
  await Like.deleteOne({ userId: req.user.id, trackId: req.params.trackId });
  res.json({ unliked: req.params.trackId });
}));

// ---- playlists ----
app.get('/api/profile/playlists', requireAuth, wrap(async (req, res) => {
  res.json(await Playlist.find({ ownerId: req.user.id }).sort({ updatedAt: -1 }));
}));

app.post('/api/profile/playlists', requireAuth, wrap(async (req, res) => {
  const { name, isPublic } = req.body;
  res.status(201).json(await Playlist.create({ ownerId: req.user.id, name, isPublic: !!isPublic }));
}));

app.get('/api/profile/playlists/:id', requireAuth, wrap(async (req, res) => {
  const pl = await Playlist.findById(req.params.id);
  if (!pl || (pl.ownerId !== req.user.id && !pl.isPublic)) return res.status(404).json({ error: 'playlist not found' });
  const ids = pl.tracks.map((t) => t.trackId);
  res.json({ ...pl.toObject(), tracks: withTracks(ids, await fetchTracks(ids, req.headers.authorization)) });
}));

// body: { "add": ["trackId"], "remove": ["trackId"] }
app.put('/api/profile/playlists/:id/tracks', requireAuth, wrap(async (req, res) => {
  const pl = await Playlist.findOne({ _id: req.params.id, ownerId: req.user.id });
  if (!pl) return res.status(404).json({ error: 'playlist not found' });
  const remove = new Set(req.body.remove || []);
  pl.tracks = pl.tracks.filter((t) => !remove.has(t.trackId));
  for (const trackId of req.body.add || []) {
    if (!pl.tracks.some((t) => t.trackId === trackId)) pl.tracks.push({ trackId });
  }
  await pl.save();
  res.json(pl);
}));

app.delete('/api/profile/playlists/:id', requireAuth, wrap(async (req, res) => {
  await Playlist.deleteOne({ _id: req.params.id, ownerId: req.user.id });
  res.json({ deleted: req.params.id });
}));

// keep this LAST so it does not swallow /me, /likes, /playlists
app.get('/api/profile/:userId', requireAuth, wrap(async (req, res) => {
  res.json(await buildProfile(req.params.userId, req, req.params.userId === req.user.id));
}));

app.use(errorHandler);

module.exports = app;

if (require.main === module && !process.env.VERCEL) {
  connectDb()
    .then(() => app.listen(PORT, () => console.log(`profile listening on ${PORT} (${os.hostname()})`)))
    .catch((err) => { console.error('startup failed', err); process.exit(1); });
}
