const os = require('os');
const express = require('express');
const mongoose = require('mongoose');
const { errorHandler } = require('./middleware');
const searchRoutes = require('./routes/searchRoutes');
const redis = require('./lib/redis');

const PORT = process.env.PORT || 3008;
const MONGO_URI = process.env.SEARCH_MONGO_URI || process.env.MONGO_URI || 'mongodb://mongo:27017/music_db';

let dbPromise = null;
async function connectDb() {
  if (mongoose.connection.readyState === 1) return;
  if (!MONGO_URI) throw new Error('SEARCH_MONGO_URI or MONGO_URI is not configured');
  if (!dbPromise) {
    dbPromise = mongoose.connect(MONGO_URI).catch((err) => {
      dbPromise = null;
      throw err;
    });
  }
  await dbPromise;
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
    console.error('[search-service] DB error:', err.message);
    res.status(503).json({ error: 'database unavailable', detail: err.message });
  }
});

// Health check endpoint
app.get('/health', (req, res) =>
  res.json({
    status: 'ok',
    service: 'search',
    instance: os.hostname(),
    db: mongoose.connection.readyState === 1,
    redis: redis.isAvailable(),
  })
);

// Mount search routes
app.use('/api/search', searchRoutes);

// Error handling middleware
app.use(errorHandler);

module.exports = app;

// Connect to MongoDB and start HTTP server when run directly (Docker / local)
if (require.main === module && !process.env.VERCEL) {
  connectDb()
    .then(() => {
      app.listen(PORT, () => {
        console.log(`[search-service] listening on ${PORT} (${os.hostname()})`);
      });
    })
    .catch((err) => {
      console.error('[search-service] Startup failed:', err);
      process.exit(1);
    });
}
