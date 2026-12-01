const os = require('os');
const express = require('express');
const mongoose = require('mongoose');
const { errorHandler } = require('./middleware');
const searchRoutes = require('./routes/searchRoutes');
const redis = require('./lib/redis');

const PORT = process.env.PORT || 3008;
const MONGO_URI = process.env.SEARCH_MONGO_URI || process.env.MONGO_URI || 'mongodb://mongo:27017/music_db';

const app = express();
app.use(express.json());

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

// Connect to MongoDB and start HTTP server
mongoose
  .connect(MONGO_URI)
  .then(() => {
    app.listen(PORT, () => {
      console.log(`[search-service] listening on ${PORT} (${os.hostname()})`);
    });
  })
  .catch((err) => {
    console.error('[search-service] Startup failed:', err);
    process.exit(1);
  });
