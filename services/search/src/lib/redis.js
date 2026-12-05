const Redis = require('ioredis');

const REDIS_URL = process.env.REDIS_URL || (process.env.VERCEL ? '' : 'redis://redis:6379');

let redisClient = null;
let isConnected = false;

if (REDIS_URL) {
  try {
    redisClient = new Redis(REDIS_URL, {
      maxRetriesPerRequest: 2,
      enableReadyCheck: true,
      lazyConnect: true,
      reconnectOnError: () => true,
      retryStrategy(times) {
        if (process.env.VERCEL && times > 2) return null;
        return Math.min(times * 150, 3000);
      },
    });

    redisClient.on('connect', () => {
      isConnected = true;
      console.log('[search-service] Redis connected');
    });

    redisClient.on('ready', () => {
      isConnected = true;
    });

    redisClient.on('error', (err) => {
      isConnected = false;
      console.warn('[search-service] Redis warning/error:', err.message);
    });

    redisClient.on('close', () => {
      isConnected = false;
    });

    // Attempt non-blocking initial connection
    redisClient.connect().catch((err) => {
      console.warn('[search-service] Redis initial connect deferred:', err.message);
    });
  } catch (e) {
    console.warn('[search-service] Failed to initialize Redis client:', e.message);
  }
}

const redisSafe = {
  isAvailable() {
    return isConnected && redisClient && redisClient.status === 'ready';
  },

  async get(key) {
    if (!this.isAvailable()) return null;
    try {
      const val = await redisClient.get(key);
      return val ? JSON.parse(val) : null;
    } catch (err) {
      console.warn(`[search-service] Redis GET failed for key "${key}":`, err.message);
      return null;
    }
  },

  async set(key, value, ttlSeconds = 300) {
    if (!this.isAvailable()) return false;
    try {
      await redisClient.set(key, JSON.stringify(value), 'EX', ttlSeconds);
      return true;
    } catch (err) {
      console.warn(`[search-service] Redis SET failed for key "${key}":`, err.message);
      return false;
    }
  },

  async del(patternOrKey) {
    if (!this.isAvailable()) return false;
    try {
      if (!patternOrKey.includes('*')) {
        await redisClient.del(patternOrKey);
        return true;
      }
      // Scan and delete matching pattern keys safely
      let cursor = '0';
      do {
        const [nextCursor, keys] = await redisClient.scan(cursor, 'MATCH', patternOrKey, 'COUNT', 50);
        cursor = nextCursor;
        if (keys && keys.length) {
          await redisClient.del(...keys);
        }
      } while (cursor !== '0');
      return true;
    } catch (err) {
      console.warn(`[search-service] Redis DEL failed for "${patternOrKey}":`, err.message);
      return false;
    }
  },

  async flushSearchCache() {
    return this.del('search:*');
  },
};

module.exports = redisSafe;
