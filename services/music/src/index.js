const os = require('os');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const mongoose = require('mongoose');
const multer = require('multer');
const cloudinary = require('cloudinary').v2;
const { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } = require('@aws-sdk/client-s3');
const { Readable } = require('stream');
const { requireAuth, wrap, errorHandler } = require('./middleware');

if (process.env.CLOUD_NAME && process.env.API_KEY && process.env.API_SECRET) {
  cloudinary.config({
    cloud_name: process.env.CLOUD_NAME,
    api_key: process.env.API_KEY,
    api_secret: process.env.API_SECRET,
  });
}

const PORT = process.env.PORT || 3002;
const MONGO_URI = process.env.MUSIC_MONGO_URI || process.env.MONGO_URI;
const SEARCH_URL = (process.env.SEARCH_URL || 'http://search:3008').replace(/\/$/, '');
const AUDIO_DIR = process.env.AUDIO_DIR || (process.env.VERCEL ? '/tmp/audio' : '/data/audio');
const MAX_UPLOAD_MB = parseInt(process.env.MAX_UPLOAD_MB, 10) || 20;
const ALLOWED_EXT = new Set(['.mp3', '.m4a', '.wav', '.ogg', '.flac']);

let dbPromise = null;
async function connectDb() {
  if (mongoose.connection.readyState === 1) return;
  if (!MONGO_URI) throw new Error('MUSIC_MONGO_URI or MONGO_URI is not configured');
  if (!dbPromise) {
    dbPromise = mongoose.connect(MONGO_URI).catch((err) => {
      dbPromise = null;
      throw err;
    });
  }
  await dbPromise;
}

// R2 storage configuration
const R2_ENABLED = !!(process.env.R2_ACCOUNT_ID && process.env.R2_ACCESS_KEY_ID && process.env.R2_SECRET_ACCESS_KEY && process.env.R2_BUCKET);
const R2_PUBLIC_BASE_URL = process.env.R2_PUBLIC_BASE_URL;
const r2 = R2_ENABLED
  ? new S3Client({
      region: 'auto',
      endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: process.env.R2_ACCESS_KEY_ID,
        secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
      },
    })
  : null;

// Every track in the app is uploaded by a user, so each one stores who posted it.
const trackSchema = new mongoose.Schema(
  {
    ownerId: { type: String, required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    artist: { type: String, required: true, trim: true, maxlength: 120 },
    album: { type: String, trim: true, maxlength: 120 },
    genre: { type: String, trim: true, default: '' }, // genre / type (e.g. DHH, love, gym)
    coverUrl: { type: String, trim: true, default: '' }, // Cloudinary cover image URL
    file: { type: String, required: true }, // generated file name inside AUDIO_DIR
    storage: { type: String, enum: ['local', 'r2'], default: 'local' },
    r2Key: { type: String, default: '' },
    audioUrl: { type: String, default: '' },
    size: Number, // bytes
  },
  { timestamps: true, toJSON: { virtuals: true } }
);
trackSchema.virtual('streamUrl').get(function () {
  if (this.audioUrl) return this.audioUrl;
  if (this.storage === 'r2' && R2_PUBLIC_BASE_URL && this.r2Key) {
    return `${R2_PUBLIC_BASE_URL.replace(/\/$/, '')}/${this.r2Key}`;
  }
  return `/api/music/stream/${this.file}`;
});
const Track = mongoose.model('Track', trackSchema);

// ---- file upload (multipart/form-data, field name: "audio") ----
if (!R2_ENABLED) {
  try {
    fs.mkdirSync(AUDIO_DIR, { recursive: true });
  } catch (err) {
    console.warn('Could not create AUDIO_DIR:', AUDIO_DIR, err.message);
  }
}
const upload = multer({
  storage: R2_ENABLED ? multer.memoryStorage() : multer.diskStorage({
    destination: AUDIO_DIR,
    // never trust the client's file name: use a random name and a whitelisted extension
    filename: (req, file, cb) =>
      cb(null, `${crypto.randomUUID()}${path.extname(file.originalname).toLowerCase()}`),
  }),
  limits: { fileSize: MAX_UPLOAD_MB * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => {
    const ok = file.mimetype.startsWith('audio/') && ALLOWED_EXT.has(path.extname(file.originalname).toLowerCase());
    cb(ok ? null : new Error('only audio files (mp3, m4a, wav, ogg, flac) are allowed'), ok);
  },
});

const removeFile = (name) => fs.promises.unlink(path.join(AUDIO_DIR, path.basename(name))).catch(() => {});
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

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
    console.error('music db error:', err.message);
    res.status(503).json({ error: 'database unavailable', detail: err.message });
  }
});

app.get('/health', (req, res) =>
  res.json({ status: 'ok', service: 'music', instance: os.hostname(), db: mongoose.connection.readyState === 1 })
);

// Upload a song.
app.post('/api/music/tracks', requireAuth, upload.single('audio'), wrap(async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'audio file is required (form field "audio")' });
  const { title, artist, album, cover_url, type, genre } = req.body;
  const extension = path.extname(req.file.originalname || '').toLowerCase();
  const randomName = `${crypto.randomUUID()}${extension}`;
  let r2Key = '';
  let audioUrl = '';

  try {
    if (R2_ENABLED) {
      r2Key = `tracks/${randomName}`;
      await r2.send(new PutObjectCommand({
        Bucket: process.env.R2_BUCKET,
        Key: r2Key,
        Body: req.file.buffer,
        ContentType: req.file.mimetype,
        ContentLength: req.file.size,
      }));
      if (R2_PUBLIC_BASE_URL) {
        audioUrl = `${R2_PUBLIC_BASE_URL.replace(/\/$/, '')}/${r2Key}`;
      }
    }

    const track = await Track.create({
      ownerId: req.user.id,
      title,
      artist: artist || 'Unknown Artist',
      album: album || '',
      genre: type || genre || '',
      coverUrl: cover_url || '',
      file: R2_ENABLED ? r2Key : req.file.filename,
      storage: R2_ENABLED ? 'r2' : 'local',
      r2Key,
      audioUrl,
      size: req.file.size,
    });

    // Invalidate search service cache asynchronously
    fetch(`${SEARCH_URL}/api/search/invalidate`, { method: 'POST' }).catch(() => {});

    res.status(201).json(track);
  } catch (err) {
    if (R2_ENABLED && r2Key) {
      await r2.send(new DeleteObjectCommand({ Bucket: process.env.R2_BUCKET, Key: r2Key })).catch(() => {});
    } else if (req.file.filename) {
      await removeFile(req.file.filename);
    }
    throw err;
  }
}));

// Browse songs. Filters: ?q=text  ?type=gym  ?genre=gym  ?ids=a,b,c
app.get('/api/music/my-tracks', requireAuth, wrap(async (req, res) => {
  res.json(await Track.find({ ownerId: req.user.id }).sort({ createdAt: -1 }).limit(100));
}));

app.get('/api/music/tracks', wrap(async (req, res) => {
  const filter = {};
  if (req.query.ids) {
    filter._id = { $in: String(req.query.ids).split(',').filter(mongoose.isValidObjectId) };
  }
  const typeFilter = req.query.type || req.query.genre;
  if (typeFilter) {
    filter.genre = new RegExp(`^${escapeRegex(String(typeFilter).trim())}$`, 'i');
  }
  if (req.query.q) {
    const rx = new RegExp(escapeRegex(String(req.query.q)), 'i');
    filter.$or = [{ title: rx }, { artist: rx }, { genre: rx }];
  }
  const limit = Math.min(parseInt(req.query.limit, 10) || 50, 100);
  res.json(await Track.find(filter).sort({ createdAt: -1 }).limit(limit));
}));

app.get('/api/music/tracks/:id', wrap(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ error: 'track not found' });
  const track = await Track.findById(req.params.id);
  if (!track) return res.status(404).json({ error: 'track not found' });
  res.json(track);
}));

app.delete('/api/music/tracks/:id', requireAuth, wrap(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ error: 'track not found' });
  const track = await Track.findOne({ _id: req.params.id, ownerId: req.user.id });
  if (!track) return res.status(404).json({ error: 'track not found' });

  if (track.storage === 'r2' && track.r2Key && r2) {
    await r2.send(new DeleteObjectCommand({ Bucket: process.env.R2_BUCKET, Key: track.r2Key })).catch(() => {});
  } else {
    await removeFile(track.file);
  }
  await Track.deleteOne({ _id: track._id });
  fetch(`${SEARCH_URL}/api/search/invalidate`, { method: 'POST' }).catch(() => {});
  res.json({ deleted: String(track._id) });
}));

// Audio streaming. Local files use Range-aware sendFile. R2 files use GetObject or a public R2 URL.
app.get('/api/music/stream/:file', wrap(async (req, res) => {
  const safeName = path.basename(req.params.file);
  const track = await Track.findOne({ $or: [{ file: safeName }, { r2Key: safeName }, { r2Key: `tracks/${safeName}` }] });

  if (track?.storage === 'r2' && track.r2Key) {
    if (track.audioUrl) return res.redirect(302, track.audioUrl);
    if (R2_PUBLIC_BASE_URL) return res.redirect(302, `${R2_PUBLIC_BASE_URL.replace(/\/$/, '')}/${track.r2Key}`);
    if (!r2) return res.status(404).json({ error: 'audio file not found' });

    try {
      const command = new GetObjectCommand({
        Bucket: process.env.R2_BUCKET,
        Key: track.r2Key,
        Range: req.headers.range,
      });
      const object = await r2.send(command);
      res.setHeader('Accept-Ranges', 'bytes');
      if (object.ContentType) res.setHeader('Content-Type', object.ContentType);
      if (object.ContentLength) res.setHeader('Content-Length', object.ContentLength);
      if (object.ContentRange) {
        res.setHeader('Content-Range', object.ContentRange);
        res.status(206);
      }
      if (object.Body instanceof Readable) object.Body.pipe(res);
      else if (object.Body) Readable.fromWeb(object.Body).pipe(res);
      else res.status(404).json({ error: 'audio file not found' });
    } catch {
      res.status(404).json({ error: 'audio file not found' });
    }
    return;
  }

  res.sendFile(path.join(AUDIO_DIR, safeName), (err) => {
    if (err && !res.headersSent) res.status(404).json({ error: 'audio file not found' });
  });
}));

// upload errors -> clean JSON responses
app.use((err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    return res.status(err.code === 'LIMIT_FILE_SIZE' ? 413 : 400).json({
      error: err.code === 'LIMIT_FILE_SIZE' ? `file is too large (max ${MAX_UPLOAD_MB} MB)` : err.message,
    });
  }
  if (err.message && err.message.startsWith('only audio files')) return res.status(400).json({ error: err.message });
  next(err);
});
app.use(errorHandler);

module.exports = app;

if (require.main === module && !process.env.VERCEL) {
  connectDb()
    .then(() => app.listen(PORT, () => console.log(`music listening on ${PORT} (${os.hostname()})`)))
    .catch((err) => { console.error('startup failed', err); process.exit(1); });
}
