const os = require('os');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const mongoose = require('mongoose');
const multer = require('multer');
const cloudinary = require('cloudinary').v2;
const { requireAuth, wrap, errorHandler } = require('./middleware');

if (process.env.CLOUD_NAME && process.env.API_KEY && process.env.API_SECRET) {
  cloudinary.config({
    cloud_name: process.env.CLOUD_NAME,
    api_key: process.env.API_KEY,
    api_secret: process.env.API_SECRET,
  });
}

const PORT = process.env.PORT || 3002;
const AUDIO_DIR = process.env.AUDIO_DIR || '/data/audio';
const MAX_UPLOAD_MB = parseInt(process.env.MAX_UPLOAD_MB, 10) || 20;
const ALLOWED_EXT = new Set(['.mp3', '.m4a', '.wav', '.ogg', '.flac']);

// Every track in the app is uploaded by a user, so each one stores who posted it.
const trackSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 120 },
    artist: { type: String, required: true, trim: true, maxlength: 120 },
    album: { type: String, trim: true, maxlength: 120 },
    genre: { type: String, trim: true, default: '' }, // genre / type (e.g. DHH, love, gym)
    coverUrl: { type: String, trim: true, default: '' }, // Cloudinary cover image URL
    file: { type: String, required: true }, // generated file name inside AUDIO_DIR
    size: Number, // bytes
  },
  { timestamps: true, toJSON: { virtuals: true } }
);
trackSchema.virtual('streamUrl').get(function () {
  return `/api/music/stream/${this.file}`;
});
const Track = mongoose.model('Track', trackSchema);

// ---- file upload (multipart/form-data, field name: "audio") ----
fs.mkdirSync(AUDIO_DIR, { recursive: true });
const upload = multer({
  storage: multer.diskStorage({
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
app.use(express.json());

app.get('/health', (req, res) =>
  res.json({ status: 'ok', service: 'music', instance: os.hostname(), db: mongoose.connection.readyState === 1 })
);

// Upload a song.
app.post('/api/music/tracks', requireAuth, upload.single('audio'), wrap(async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'audio file is required (form field "audio")' });
  const { title, artist, album, cover_url, type, genre } = req.body;
  try {
    const track = await Track.create({
      title,
      artist: artist || 'Unknown Artist',
      album: album || '',
      genre: type || genre || '',
      coverUrl: cover_url || '',
      file: req.file.filename,
      size: req.file.size,
    });

    // Invalidate search service cache asynchronously
    fetch(`${process.env.SEARCH_URL || 'http://search:3008'}/api/search/invalidate`, { method: 'POST' }).catch(() => {});

    res.status(201).json(track);
  } catch (err) {
    await removeFile(req.file.filename); // do not leave an orphan file if validation failed
    throw err;
  }
}));

// Browse songs. Filters: ?q=text  ?type=gym  ?genre=gym  ?ids=a,b,c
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


// Audio streaming. res.sendFile understands HTTP Range, so seeking in the player works.
app.get('/api/music/stream/:file', (req, res) => {
  const safeName = path.basename(req.params.file); // blocks ../ path traversal
  res.sendFile(path.join(AUDIO_DIR, safeName), (err) => {
    if (err && !res.headersSent) res.status(404).json({ error: 'audio file not found' });
  });
});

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

mongoose
  .connect(process.env.MONGO_URI)
  .then(() => app.listen(PORT, () => console.log(`music listening on ${PORT} (${os.hostname()})`)))
  .catch((err) => { console.error('startup failed', err); process.exit(1); });
