const searchService = require('../services/searchService');

const searchController = {
  // GET /api/search/suggestions?q=...
  async getSuggestions(req, res) {
    const { q } = req.query;
    const result = await searchService.getSuggestions(q);
    if (result._fromCache) {
      res.setHeader('X-Cache', 'HIT');
    } else {
      res.setHeader('X-Cache', 'MISS');
    }
    res.json(result);
  },

  // GET /api/search/songs?q=...&page=1&limit=20
  async searchSongs(req, res) {
    const { q, page, limit } = req.query;
    const result = await searchService.searchSongs(q, page, limit);
    if (result._fromCache) {
      res.setHeader('X-Cache', 'HIT');
    } else {
      res.setHeader('X-Cache', 'MISS');
    }
    res.json(result);
  },

  // GET /api/search/artists?q=...&page=1&limit=20
  async searchArtists(req, res) {
    const { q, page, limit } = req.query;
    const result = await searchService.searchArtists(q, page, limit);
    if (result._fromCache) {
      res.setHeader('X-Cache', 'HIT');
    } else {
      res.setHeader('X-Cache', 'MISS');
    }
    res.json(result);
  },

  // GET /api/search/albums?q=...&page=1&limit=20
  async searchAlbums(req, res) {
    const { q, page, limit } = req.query;
    const result = await searchService.searchAlbums(q, page, limit);
    if (result._fromCache) {
      res.setHeader('X-Cache', 'HIT');
    } else {
      res.setHeader('X-Cache', 'MISS');
    }
    res.json(result);
  },

  // GET /api/search/discover
  async getDiscover(req, res) {
    const result = await searchService.getDiscover();
    if (result._fromCache) {
      res.setHeader('X-Cache', 'HIT');
    } else {
      res.setHeader('X-Cache', 'MISS');
    }
    res.json(result);
  },

  // POST /api/search/invalidate (internal/webhook invalidation)
  async invalidateCache(req, res) {
    await searchService.invalidateCache();
    res.json({ success: true, message: 'Search cache invalidated' });
  },
};

module.exports = searchController;
