const mongoose = require('mongoose');

const trackSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 120 },
    artist: { type: String, required: true, trim: true, maxlength: 120 },
    album: { type: String, trim: true, maxlength: 120, default: '' },
    genre: { type: String, trim: true, default: '' },
    coverUrl: { type: String, trim: true, default: '' },
    file: { type: String, required: true },
    storage: { type: String, enum: ['local', 'r2'], default: 'local' },
    r2Key: { type: String, default: '' },
    audioUrl: { type: String, default: '' },
    size: Number,
  },
  { timestamps: true, toJSON: { virtuals: true } }
);

trackSchema.virtual('streamUrl').get(function () {
  if (this.audioUrl) return this.audioUrl;
  if (this.storage === 'r2' && process.env.R2_PUBLIC_BASE_URL && this.r2Key) {
    return `${process.env.R2_PUBLIC_BASE_URL.replace(/\/$/, '')}/${this.r2Key}`;
  }
  return `/api/music/stream/${this.file}`;
});

// Indexes to speed up title, artist, album, and genre searches
trackSchema.index({ title: 1 });
trackSchema.index({ artist: 1 });
trackSchema.index({ album: 1 });
trackSchema.index({ genre: 1 });
trackSchema.index({ createdAt: -1 });

// Text index for full-text search capability
trackSchema.index(
  { title: 'text', artist: 'text', album: 'text', genre: 'text' },
  { weights: { title: 10, artist: 5, album: 3, genre: 1 } }
);

module.exports = mongoose.model('Track', trackSchema);
