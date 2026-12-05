const os = require('os');
const express = require('express');
const mongoose = require('mongoose');
const { requireAuth, wrap, errorHandler } = require('./middleware');

const PORT = process.env.PORT || 3007;
const MONGO_URI = process.env.ANALYTICS_MONGO_URI || process.env.MONGO_URI;

let dbPromise = null;
async function connectDb() {
  if (mongoose.connection.readyState === 1) return;
  if (!MONGO_URI) throw new Error('ANALYTICS_MONGO_URI or MONGO_URI is not configured');
  if (!dbPromise) {
    dbPromise = mongoose.connect(MONGO_URI).catch((err) => {
      dbPromise = null;
      throw err;
    });
  }
  await dbPromise;
}

// Monthly listening stats per user
// month is stored in "YYYY-MM" format (e.g. "2026-11")
const listeningStatSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, index: true },
    month: { type: String, required: true, index: true }, // "YYYY-MM"
    totalSeconds: { type: Number, default: 0 },
    lastActiveAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

listeningStatSchema.index({ userId: 1, month: 1 }, { unique: true });
const ListeningStat = mongoose.model('ListeningStat', listeningStatSchema);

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
    console.error('analytics db error:', err.message);
    res.status(503).json({ error: 'database unavailable', detail: err.message });
  }
});

app.get('/health', (req, res) =>
  res.json({
    status: 'ok',
    service: 'analytics',
    instance: os.hostname(),
    db: mongoose.connection.readyState === 1,
  })
);

function getMonthString(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

function getPrevMonthString(date = new Date()) {
  const d = new Date(date.getFullYear(), date.getMonth() - 1, 1);
  return getMonthString(d);
}

// Heartbeat / ping to record listening duration (e.g., sends seconds=5 or 10 every few seconds)
app.post('/api/analytics/heartbeat', requireAuth, wrap(async (req, res) => {
  const userId = req.user.id;
  const seconds = Math.min(Math.max(parseInt(req.body.seconds, 10) || 0, 1), 60); // limit 1-60s per ping
  const currentMonth = getMonthString();

  const record = await ListeningStat.findOneAndUpdate(
    { userId, month: currentMonth },
    {
      $inc: { totalSeconds: seconds },
      $set: { lastActiveAt: new Date() },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  res.json({
    month: record.month,
    totalSeconds: record.totalSeconds,
    totalMinutes: Math.round(record.totalSeconds / 60),
    totalHours: +(record.totalSeconds / 3600).toFixed(2),
  });
}));

// Get listening stats for current user
// Supports query: ?period=this_month | last_month | all_time (or ?month=YYYY-MM)
app.get('/api/analytics/stats', requireAuth, wrap(async (req, res) => {
  const userId = req.user.id;
  const period = req.query.period || 'this_month';
  const currentMonth = getMonthString();
  const prevMonth = getPrevMonthString();

  const [thisMonthRecord, lastMonthRecord, allRecords] = await Promise.all([
    ListeningStat.findOne({ userId, month: currentMonth }),
    ListeningStat.findOne({ userId, month: prevMonth }),
    ListeningStat.find({ userId }),
  ]);

  const thisMonthSec = thisMonthRecord?.totalSeconds || 0;
  const lastMonthSec = lastMonthRecord?.totalSeconds || 0;
  const allTimeSec = allRecords.reduce((acc, r) => acc + (r.totalSeconds || 0), 0);

  // percentage change from last month
  let percentChange = 0;
  if (lastMonthSec > 0) {
    percentChange = Math.round(((thisMonthSec - lastMonthSec) / lastMonthSec) * 100);
  } else if (thisMonthSec > 0) {
    percentChange = 100;
  }

  let activeSec = thisMonthSec;
  if (period === 'last_month') {
    activeSec = lastMonthSec;
  } else if (period === 'all_time') {
    activeSec = allTimeSec;
  }

  res.json({
    period,
    totalSeconds: activeSec,
    totalMinutes: Math.round(activeSec / 60),
    totalHours: +(activeSec / 3600).toFixed(1),
    thisMonth: {
      month: currentMonth,
      totalSeconds: thisMonthSec,
      totalMinutes: Math.round(thisMonthSec / 60),
      totalHours: +(thisMonthSec / 3600).toFixed(1),
    },
    lastMonth: {
      month: prevMonth,
      totalSeconds: lastMonthSec,
      totalMinutes: Math.round(lastMonthSec / 60),
      totalHours: +(lastMonthSec / 3600).toFixed(1),
    },
    allTime: {
      totalSeconds: allTimeSec,
      totalMinutes: Math.round(allTimeSec / 60),
      totalHours: +(allTimeSec / 3600).toFixed(1),
    },
    percentChange,
    history: allRecords.map((r) => ({
      month: r.month,
      totalMinutes: Math.round(r.totalSeconds / 60),
      totalHours: +(r.totalSeconds / 3600).toFixed(1),
    })),
  });
}));

app.use(errorHandler);

module.exports = app;

if (require.main === module && !process.env.VERCEL) {
  connectDb()
    .then(() =>
      app.listen(PORT, () =>
        console.log(`analytics service listening on ${PORT} (${os.hostname()})`)
      )
    )
    .catch((err) => {
      console.error('startup failed', err);
      process.exit(1);
    });
}
