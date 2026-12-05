const os = require('os');
const express = require('express');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const Redis = require('ioredis');
const { requireAuth, wrap, errorHandler } = require('./middleware');

const PORT = process.env.PORT || 3001;
const MONGO_URI = process.env.AUTH_MONGO_URI || process.env.MONGO_URI;

const redis = process.env.REDIS_URL
  ? new Redis(process.env.REDIS_URL, { maxRetriesPerRequest: 1, connectTimeout: 3000, lazyConnect: true })
  : null;
if (redis) redis.on('error', (err) => console.warn('auth redis error:', err.message));

let dbPromise = null;
async function connectDb() {
  if (mongoose.connection.readyState === 1) return;
  if (!MONGO_URI) throw new Error('AUTH_MONGO_URI or MONGO_URI is not configured');
  if (!dbPromise) {
    dbPromise = mongoose.connect(MONGO_URI).catch((err) => {
      dbPromise = null;
      throw err;
    });
  }
  await dbPromise;
}

const User = mongoose.model(
  'User',
  new mongoose.Schema(
    {
      username: { type: String, required: true, unique: true, trim: true, minlength: 3 },
      email: { type: String, required: true, unique: true, lowercase: true, trim: true },
      passwordHash: { type: String, required: true },
    },
    { timestamps: true }
  )
);

const signToken = (user) => {
  if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET is not configured');
  return jwt.sign({ id: user.id, username: user.username }, process.env.JWT_SECRET, { expiresIn: '1d' });
};

// Redis-based rate limit: max 10 login/signup attempts per IP per minute (degrades gracefully if Redis is unavailable)
const attemptLimiter = wrap(async (req, res, next) => {
  if (!redis) return next();
  try {
    const key = `rl:auth:${req.ip}`;
    const hits = await redis.incr(key);
    if (hits === 1) await redis.expire(key, 60);
    if (hits > 10) return res.status(429).json({ error: 'too many attempts, try again in a minute' });
  } catch (err) {
    console.warn('rate limit skipped (redis unavailable):', err.message);
  }
  next();
});

const app = express();
app.set('trust proxy', 1); // we are behind Nginx / Vercel edge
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
    console.error('auth db error:', err.message);
    res.status(503).json({ error: 'database unavailable', detail: err.message });
  }
});

app.get('/health', (req, res) =>
  res.json({
    status: 'ok',
    service: 'auth',
    instance: os.hostname(), // changes between replicas, handy to see load balancing
    db: mongoose.connection.readyState === 1,
  })
);

app.post('/api/auth/signup', attemptLimiter, wrap(async (req, res) => {
  const { username, email, password } = req.body;
  if (!username || !email || !password || password.length < 6) {
    return res.status(400).json({ error: 'username, email and a password of 6+ characters are required' });
  }
  const passwordHash = await bcrypt.hash(password, 10);
  const user = await User.create({ username, email, passwordHash });
  res.status(201).json({ token: signToken(user), user: { id: user.id, username, email: user.email } });
}));

app.post('/api/auth/login', attemptLimiter, wrap(async (req, res) => {
  const { email, password } = req.body;
  const user = email && (await User.findOne({ email: String(email).toLowerCase() }));
  if (!user || !(await bcrypt.compare(String(password), user.passwordHash))) {
    return res.status(401).json({ error: 'invalid email or password' });
  }
  res.json({ token: signToken(user), user: { id: user.id, username: user.username, email: user.email } });
}));

app.get('/api/auth/me', requireAuth, wrap(async (req, res) => {
  const user = await User.findById(req.user.id).select('-passwordHash');
  if (!user) return res.status(404).json({ error: 'user not found' });
  res.json(user);
}));

app.use(errorHandler);

module.exports = app;

if (require.main === module && !process.env.VERCEL) {
  connectDb()
    .then(() => app.listen(PORT, () => console.log(`auth listening on ${PORT} (${os.hostname()})`)))
    .catch((err) => { console.error('startup failed', err); process.exit(1); });
}
