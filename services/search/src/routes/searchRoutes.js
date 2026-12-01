const express = require('express');
const { wrap, optionalAuth, requireAuth } = require('../middleware');
const searchController = require('../controllers/searchController');

const router = express.Router();

// Autocomplete suggestions (songs, artists, albums, topResult)
router.get('/suggestions', optionalAuth, wrap(searchController.getSuggestions));

// Full paginated song search
router.get('/songs', optionalAuth, wrap(searchController.searchSongs));

// Full paginated artist search
router.get('/artists', optionalAuth, wrap(searchController.searchArtists));

// Full paginated album search
router.get('/albums', optionalAuth, wrap(searchController.searchAlbums));

// Trending & discover on search bar open
router.get('/discover', optionalAuth, wrap(searchController.getDiscover));

// Cache invalidation endpoint (can be called by music service or webhook)
router.post('/invalidate', wrap(searchController.invalidateCache));

module.exports = router;
