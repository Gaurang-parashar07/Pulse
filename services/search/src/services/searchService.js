const Track = require('../models/Track');
const redis = require('../lib/redis');

function resolveStreamUrl(t) {
  if (t.audioUrl) return t.audioUrl;
  if (t.storage === 'r2' && process.env.R2_PUBLIC_BASE_URL && t.r2Key) {
    return `${process.env.R2_PUBLIC_BASE_URL.replace(/\/$/, '')}/${t.r2Key}`;
  }
  return `/api/music/stream/${t.file}`;
}

function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Levenshtein distance for lightweight typo tolerance
function levenshteinDistance(a, b) {
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;
  const matrix = [];
  for (let i = 0; i <= b.length; i++) matrix[i] = [i];
  for (let j = 0; j <= a.length; j++) matrix[0][j] = j;

  for (let i = 1; i <= b.length; i++) {
    for (let j = 1; j <= a.length; j++) {
      if (b.charAt(i - 1) === a.charAt(j - 1)) {
        matrix[i][j] = matrix[i - 1][j - 1];
      } else {
        matrix[i][j] = Math.min(
          matrix[i - 1][j - 1] + 1, // substitution
          matrix[i][j - 1] + 1,     // insertion
          matrix[i - 1][j] + 1      // deletion
        );
      }
    }
  }
  return matrix[b.length][a.length];
}

class SearchService {
  /**
   * Helper to extract individual artists from comma/ampersand separated artist strings
   */
  parseArtists(artistString) {
    if (!artistString) return [];
    return artistString
      .split(/[,&/]/)
      .map((a) => a.trim())
      .filter((a) => a.length > 0);
  }

  /**
   * Find typo correction candidates if zero matches were found
   */
  async findTypoCorrection(normQ) {
    if (normQ.length < 3) return null;

    // Pull distinct titles, artists, and albums
    const [titles, artists, albums] = await Promise.all([
      Track.distinct('title'),
      Track.distinct('artist'),
      Track.distinct('album'),
    ]);

    const candidates = new Set();
    titles.forEach((t) => t && candidates.add(t));
    albums.forEach((a) => a && candidates.add(a));
    artists.forEach((art) => {
      this.parseArtists(art).forEach((a) => candidates.add(a));
    });

    let bestMatch = null;
    let minDistance = 3; // only accept distance <= 2

    for (const cand of candidates) {
      const candNorm = cand.toLowerCase();
      // Check full string distance
      const dist = levenshteinDistance(normQ, candNorm);
      if (dist < minDistance) {
        minDistance = dist;
        bestMatch = cand;
      }
      // Check individual words in candidate
      const words = candNorm.split(/\s+/);
      for (const w of words) {
        if (w.length >= 3) {
          const wDist = levenshteinDistance(normQ, w);
          if (wDist < minDistance) {
            minDistance = wDist;
            bestMatch = cand;
          }
        }
      }
    }

    return bestMatch;
  }

  /**
   * 1. GET /api/search/suggestions?q=...
   * Returns matching songs, artists, and albums with Spotify-style top result
   */
  async getSuggestions(query = '') {
    const normQ = String(query || '').trim().toLowerCase();
    if (!normQ) {
      return {
        query: '',
        topResult: null,
        suggestions: [],
        songs: [],
        artists: [],
        albums: [],
      };
    }

    const cacheKey = `search:suggestions:${normQ}`;
    const cached = await redis.get(cacheKey);
    if (cached) {
      return { ...cached, _fromCache: true };
    }

    const rx = new RegExp(escapeRegex(normQ), 'i');
    const prefixRx = new RegExp('^' + escapeRegex(normQ), 'i');

    // Query songs matching title, artist, album, or genre
    let matchingTracks = await Track.find({
      $or: [{ title: rx }, { artist: rx }, { album: rx }, { genre: rx }],
    })
      .sort({ createdAt: -1 })
      .limit(30)
      .lean();

    let didYouMean = null;
    // If no direct matches, attempt typo tolerance
    if (!matchingTracks.length) {
      const correction = await this.findTypoCorrection(normQ);
      if (correction) {
        didYouMean = correction;
        const corrRx = new RegExp(escapeRegex(correction), 'i');
        matchingTracks = await Track.find({
          $or: [{ title: corrRx }, { artist: corrRx }, { album: corrRx }],
        })
          .limit(20)
          .lean();
      }
    }

    // Rank songs: prefix matches first, then substring
    const songs = [...matchingTracks]
      .sort((a, b) => {
        const aPrefix = prefixRx.test(a.title) ? 1 : 0;
        const bPrefix = prefixRx.test(b.title) ? 1 : 0;
        if (aPrefix !== bPrefix) return bPrefix - aPrefix;
        return 0;
      })
      .slice(0, 6)
      .map((t) => ({
        _id: t._id,
        id: t._id,
        title: t.title,
        artist: t.artist,
        album: t.album || '',
        genre: t.genre || '',
        coverUrl: t.coverUrl || '',
        file: t.file,
        streamUrl: resolveStreamUrl(t),
      }));

    // Extract & rank matching artists dynamically
    const allTracks = await Track.find({}).lean();
    const artistMap = new Map();

    allTracks.forEach((t) => {
      const artistNames = this.parseArtists(t.artist);
      artistNames.forEach((name) => {
        const nameNorm = name.toLowerCase();
        if (nameNorm.includes(normQ) || (didYouMean && nameNorm.includes(didYouMean.toLowerCase()))) {
          const entry = artistMap.get(name) || {
            name,
            trackCount: 0,
            coverUrl: t.coverUrl || '',
            genres: new Set(),
            tracks: [],
          };
          entry.trackCount += 1;
          if (t.coverUrl && !entry.coverUrl) entry.coverUrl = t.coverUrl;
          if (t.genre) entry.genres.add(t.genre);
          if (entry.tracks.length < 5) entry.tracks.push(t.title);
          artistMap.set(name, entry);
        }
      });
    });

    const artists = Array.from(artistMap.values())
      .map((a) => ({
        name: a.name,
        trackCount: a.trackCount,
        coverUrl: a.coverUrl,
        genre: Array.from(a.genres)[0] || '',
        tracks: a.tracks,
      }))
      .sort((a, b) => {
        const aPrefix = prefixRx.test(a.name) ? 1 : 0;
        const bPrefix = prefixRx.test(b.name) ? 1 : 0;
        if (aPrefix !== bPrefix) return bPrefix - aPrefix;
        return b.trackCount - a.trackCount;
      })
      .slice(0, 4);

    // Extract & rank matching albums dynamically
    const albumMap = new Map();
    allTracks.forEach((t) => {
      if (t.album && t.album.trim()) {
        const alb = t.album.trim();
        const albNorm = alb.toLowerCase();
        if (albNorm.includes(normQ) || (didYouMean && albNorm.includes(didYouMean.toLowerCase()))) {
          const entry = albumMap.get(alb) || {
            name: alb,
            artist: t.artist,
            trackCount: 0,
            coverUrl: t.coverUrl || '',
          };
          entry.trackCount += 1;
          if (t.coverUrl && !entry.coverUrl) entry.coverUrl = t.coverUrl;
          albumMap.set(alb, entry);
        }
      }
    });

    const albums = Array.from(albumMap.values())
      .sort((a, b) => b.trackCount - a.trackCount)
      .slice(0, 4);

    // Determine Top Result (best match)
    let topResult = null;
    if (artists.length && (prefixRx.test(artists[0].name) || artists[0].name.toLowerCase() === normQ)) {
      topResult = { type: 'artist', ...artists[0] };
    } else if (songs.length) {
      topResult = { type: 'song', ...songs[0] };
    } else if (artists.length) {
      topResult = { type: 'artist', ...artists[0] };
    } else if (albums.length) {
      topResult = { type: 'album', ...albums[0] };
    }

    // Build consolidated autocomplete suggestions
    const suggestions = [
      ...songs.map((s) => ({ text: s.title, type: 'song', id: s.id, subtitle: s.artist, coverUrl: s.coverUrl })),
      ...artists.map((a) => ({ text: a.name, type: 'artist', subtitle: `${a.trackCount} tracks`, coverUrl: a.coverUrl })),
      ...albums.map((al) => ({ text: al.name, type: 'album', subtitle: `Album · ${al.artist}`, coverUrl: al.coverUrl })),
    ].slice(0, 10);

    const result = {
      query: normQ,
      didYouMean,
      topResult,
      suggestions,
      songs,
      artists,
      albums,
    };

    // Cache in Redis for 300 seconds
    await redis.set(cacheKey, result, 300);

    return result;
  }

  /**
   * 2. GET /api/search/songs?q=...&page=1&limit=20
   * Paginated song search
   */
  async searchSongs(query = '', page = 1, limit = 20) {
    const normQ = String(query || '').trim().toLowerCase();
    const p = Math.max(1, parseInt(page, 10) || 1);
    const l = Math.min(Math.max(1, parseInt(limit, 10) || 20), 100);

    const cacheKey = `search:songs:${normQ}:${p}:${l}`;
    const cached = await redis.get(cacheKey);
    if (cached) {
      return { ...cached, _fromCache: true };
    }

    const filter = {};
    if (normQ) {
      const rx = new RegExp(escapeRegex(normQ), 'i');
      filter.$or = [{ title: rx }, { artist: rx }, { album: rx }, { genre: rx }];
    }

    const [total, tracks] = await Promise.all([
      Track.countDocuments(filter),
      Track.find(filter)
        .sort({ createdAt: -1 })
        .skip((p - 1) * l)
        .limit(l)
        .lean(),
    ]);

    const songs = tracks.map((t) => ({
      _id: t._id,
      id: t._id,
      title: t.title,
      artist: t.artist,
      album: t.album || '',
      genre: t.genre || '',
      coverUrl: t.coverUrl || '',
      file: t.file,
      streamUrl: resolveStreamUrl(t),
      createdAt: t.createdAt,
    }));

    const result = {
      query: normQ,
      page: p,
      limit: l,
      total,
      totalPages: Math.ceil(total / l) || 1,
      songs,
    };

    await redis.set(cacheKey, result, 180);
    return result;
  }

  /**
   * 3. GET /api/search/artists?q=...&page=1&limit=20
   * Paginated artist search
   */
  async searchArtists(query = '', page = 1, limit = 20) {
    const normQ = String(query || '').trim().toLowerCase();
    const p = Math.max(1, parseInt(page, 10) || 1);
    const l = Math.min(Math.max(1, parseInt(limit, 10) || 20), 50);

    const cacheKey = `search:artists:${normQ}:${p}:${l}`;
    const cached = await redis.get(cacheKey);
    if (cached) {
      return { ...cached, _fromCache: true };
    }

    const allTracks = await Track.find({}).lean();
    const artistMap = new Map();

    allTracks.forEach((t) => {
      const names = this.parseArtists(t.artist);
      names.forEach((name) => {
        const nameNorm = name.toLowerCase();
        if (!normQ || nameNorm.includes(normQ)) {
          const entry = artistMap.get(name) || {
            name,
            trackCount: 0,
            coverUrl: t.coverUrl || '',
            genres: new Set(),
            sampleTracks: [],
          };
          entry.trackCount += 1;
          if (t.coverUrl && !entry.coverUrl) entry.coverUrl = t.coverUrl;
          if (t.genre) entry.genres.add(t.genre);
          if (entry.sampleTracks.length < 3) entry.sampleTracks.push(t.title);
          artistMap.set(name, entry);
        }
      });
    });

    const allArtists = Array.from(artistMap.values())
      .map((a) => ({
        name: a.name,
        trackCount: a.trackCount,
        coverUrl: a.coverUrl,
        genre: Array.from(a.genres)[0] || '',
        sampleTracks: a.sampleTracks,
      }))
      .sort((a, b) => b.trackCount - a.trackCount);

    const total = allArtists.length;
    const startIndex = (p - 1) * l;
    const artists = allArtists.slice(startIndex, startIndex + l);

    const result = {
      query: normQ,
      page: p,
      limit: l,
      total,
      totalPages: Math.ceil(total / l) || 1,
      artists,
    };

    await redis.set(cacheKey, result, 180);
    return result;
  }

  /**
   * 4. GET /api/search/albums?q=...&page=1&limit=20
   * Paginated album search
   */
  async searchAlbums(query = '', page = 1, limit = 20) {
    const normQ = String(query || '').trim().toLowerCase();
    const p = Math.max(1, parseInt(page, 10) || 1);
    const l = Math.min(Math.max(1, parseInt(limit, 10) || 20), 50);

    const cacheKey = `search:albums:${normQ}:${p}:${l}`;
    const cached = await redis.get(cacheKey);
    if (cached) {
      return { ...cached, _fromCache: true };
    }

    const allTracks = await Track.find({}).lean();
    const albumMap = new Map();

    allTracks.forEach((t) => {
      if (t.album && t.album.trim()) {
        const albumName = t.album.trim();
        const albNorm = albumName.toLowerCase();
        if (!normQ || albNorm.includes(normQ)) {
          const entry = albumMap.get(albumName) || {
            name: albumName,
            artist: t.artist,
            trackCount: 0,
            coverUrl: t.coverUrl || '',
            tracks: [],
          };
          entry.trackCount += 1;
          if (t.coverUrl && !entry.coverUrl) entry.coverUrl = t.coverUrl;
          if (entry.tracks.length < 5) entry.tracks.push(t.title);
          albumMap.set(albumName, entry);
        }
      }
    });

    const allAlbums = Array.from(albumMap.values()).sort((a, b) => b.trackCount - a.trackCount);
    const total = allAlbums.length;
    const startIndex = (p - 1) * l;
    const albums = allAlbums.slice(startIndex, startIndex + l);

    const result = {
      query: normQ,
      page: p,
      limit: l,
      total,
      totalPages: Math.ceil(total / l) || 1,
      albums,
    };

    await redis.set(cacheKey, result, 180);
    return result;
  }

  /**
   * 5. GET /api/search/discover
   * Returns trending songs, popular artists, and genres from real DB catalog
   */
  async getDiscover() {
    const cacheKey = 'search:discover';
    const cached = await redis.get(cacheKey);
    if (cached) {
      return { ...cached, _fromCache: true };
    }

    // Real dynamic aggregation from MongoDB
    const allTracks = await Track.find({}).sort({ createdAt: -1 }).lean();

    // Trending songs: recent tracks with valid metadata
    const trendingSongs = allTracks.slice(0, 8).map((t) => ({
      _id: t._id,
      id: t._id,
      title: t.title,
      artist: t.artist,
      album: t.album || '',
      genre: t.genre || '',
      coverUrl: t.coverUrl || '',
      streamUrl: resolveStreamUrl(t),
    }));

    // Popular artists: ranked by song catalog frequency
    const artistCountMap = new Map();
    allTracks.forEach((t) => {
      this.parseArtists(t.artist).forEach((name) => {
        const entry = artistCountMap.get(name) || {
          name,
          trackCount: 0,
          coverUrl: t.coverUrl || '',
        };
        entry.trackCount += 1;
        if (t.coverUrl && !entry.coverUrl) entry.coverUrl = t.coverUrl;
        artistCountMap.set(name, entry);
      });
    });

    const popularArtists = Array.from(artistCountMap.values())
      .sort((a, b) => b.trackCount - a.trackCount)
      .slice(0, 8);

    // Popular genres
    const genreCountMap = new Map();
    allTracks.forEach((t) => {
      if (t.genre && t.genre.trim()) {
        t.genre.split(/[,/]/).forEach((g) => {
          const gn = g.trim();
          if (gn) {
            genreCountMap.set(gn, (genreCountMap.get(gn) || 0) + 1);
          }
        });
      }
    });

    const popularGenres = Array.from(genreCountMap.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);

    const result = {
      trendingSongs,
      popularArtists,
      popularGenres,
      catalogSize: allTracks.length,
    };

    await redis.set(cacheKey, result, 600); // 10 minutes TTL
    return result;
  }

  /**
   * Cache Invalidation: flushes all search:* keys
   */
  async invalidateCache() {
    return redis.flushSearchCache();
  }
}

module.exports = new SearchService();
