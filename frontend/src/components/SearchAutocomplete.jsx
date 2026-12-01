import { useState, useEffect, useRef, useCallback } from 'react';
import { api, streamUrl } from '../api/client.js';
import { usePlayer } from '../context/PlayerContext.jsx';
import { coverStyle, initials } from '../lib/format.js';

export default function SearchAutocomplete({ onSelectArtist, onSelectSong }) {
  const { playTrack, current, playing } = usePlayer();
  const [query, setQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState(null);
  const [discoverData, setDiscoverData] = useState(null);
  const [recentHistory, setRecentHistory] = useState([]);
  const [error, setError] = useState('');

  const containerRef = useRef(null);
  const inputRef = useRef(null);
  const debounceTimerRef = useRef(null);
  const abortControllerRef = useRef(null);

  // Fetch discover recommendations on first load / focus
  const loadDiscover = useCallback(async () => {
    try {
      const [disc, hist] = await Promise.all([
        api.searchDiscover().catch(() => null),
        api.history().catch(() => []),
      ]);
      setDiscoverData(disc);
      if (hist && hist.length) {
        const uniqueIds = [...new Set(hist.map((h) => h.trackId))].slice(0, 4);
        if (uniqueIds.length) {
          const tracks = await api.tracks({ ids: uniqueIds.join(',') }).catch(() => []);
          setRecentHistory(tracks || []);
        }
      }
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    loadDiscover();
  }, [loadDiscover]);

  // Click outside listener to close dropdown
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  // Perform debounced search with AbortController
  const performSearch = useCallback((searchTerm) => {
    const q = searchTerm.trim();
    if (!q) {
      setResults(null);
      setLoading(false);
      return;
    }

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setLoading(true);
    setError('');

    api.searchSuggestions(q, controller.signal)
      .then((data) => {
        setResults(data);
        setLoading(false);
      })
      .catch((err) => {
        if (err.name === 'AbortError') return;
        setError(err.message || 'Search failed');
        setLoading(false);
      });
  }, []);

  const handleInputChange = (e) => {
    const val = e.target.value;
    setQuery(val);
    setIsOpen(true);

    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    if (!val.trim()) {
      setResults(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    debounceTimerRef.current = setTimeout(() => {
      performSearch(val);
    }, 300);
  };

  const handleClear = () => {
    setQuery('');
    setResults(null);
    setLoading(false);
    if (inputRef.current) inputRef.current.focus();
  };

  const handlePlaySong = (song, playlist = null) => {
    const list = playlist && playlist.length ? playlist : [song];
    playTrack(song, list);
    if (onSelectSong) onSelectSong(song);
    setIsOpen(false);
  };

  const handleArtistClick = (artistName) => {
    setQuery(artistName);
    performSearch(artistName);
    if (onSelectArtist) onSelectArtist(artistName);
  };

  return (
    <div className="tf-search-wrapper" ref={containerRef}>
      {/* Search Input Bar */}
      <div className="tf-search-bar" role="search">
        <svg
          className="tf-search-icon"
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <circle cx="11" cy="11" r="8" />
          <path d="M21 21l-4.35-4.35" />
        </svg>

        <input
          ref={inputRef}
          type="text"
          placeholder="Search for songs, artists, playlists..."
          value={query}
          onChange={handleInputChange}
          onFocus={() => setIsOpen(true)}
          aria-label="Search for songs, artists, playlists"
          aria-autocomplete="list"
          aria-expanded={isOpen}
        />

        {loading && (
          <div className="tf-search-spinner" aria-label="Searching...">
            <div className="tf-mini-spin"></div>
          </div>
        )}

        {query && !loading && (
          <button
            type="button"
            className="tf-search-clear"
            onClick={handleClear}
            aria-label="Clear search query"
          >
            ✕
          </button>
        )}
      </div>

      {/* Autocomplete & Discover Dropdown */}
      {isOpen && (
        <div className="tf-search-dropdown" role="region" aria-label="Search results and recommendations">
          {/* ── STATE A: EMPTY QUERY (DISCOVER & RECENT) ── */}
          {!query.trim() && (
            <div className="tf-discover-view">
              {/* Recently Played */}
              {recentHistory.length > 0 && (
                <div className="tf-search-section">
                  <div className="tf-search-section-title">
                    <span>🕒</span> Recently Played
                  </div>
                  <div className="tf-recent-chips">
                    {recentHistory.map((track) => (
                      <div
                        key={track._id}
                        className="tf-recent-chip"
                        onClick={() => handlePlaySong(track, recentHistory)}
                        title={`Play ${track.title}`}
                      >
                        {track.coverUrl ? (
                          <img src={track.coverUrl} alt="" className="tf-chip-thumb" />
                        ) : (
                          <div className="tf-chip-thumb tf-chip-fallback" style={coverStyle(track.title)}>
                            {initials(track.title)}
                          </div>
                        )}
                        <span className="tf-chip-title">{track.title}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Trending Songs */}
              {discoverData?.trendingSongs?.length > 0 && (
                <div className="tf-search-section">
                  <div className="tf-search-section-title">
                    <span>🔥</span> Trending Songs
                  </div>
                  <div className="tf-results-list">
                    {discoverData.trendingSongs.slice(0, 4).map((song) => (
                      <div
                        key={song._id || song.id}
                        className="tf-result-item"
                        onClick={() => handlePlaySong(song, discoverData.trendingSongs)}
                      >
                        {song.coverUrl ? (
                          <img src={song.coverUrl} alt="" className="tf-item-cover" />
                        ) : (
                          <div className="tf-item-cover tf-item-fallback" style={coverStyle(song.title)}>
                            {initials(song.title)}
                          </div>
                        )}
                        <div className="tf-item-info">
                          <div className="tf-item-title">{song.title}</div>
                          <div className="tf-item-sub">
                            {song.artist} {song.genre ? `· ${song.genre}` : ''}
                          </div>
                        </div>
                        <button
                          type="button"
                          className="tf-quick-play-btn"
                          aria-label={`Play ${song.title}`}
                        >
                          ▶
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Popular Artists */}
              {discoverData?.popularArtists?.length > 0 && (
                <div className="tf-search-section">
                  <div className="tf-search-section-title">
                    <span>👑</span> Popular Artists
                  </div>
                  <div className="tf-artist-pills">
                    {discoverData.popularArtists.slice(0, 6).map((art) => (
                      <button
                        key={art.name}
                        type="button"
                        className="tf-artist-pill"
                        onClick={() => handleArtistClick(art.name)}
                      >
                        {art.coverUrl ? (
                          <img src={art.coverUrl} alt="" className="tf-pill-avatar" />
                        ) : (
                          <div className="tf-pill-avatar tf-pill-fallback">
                            {initials(art.name)}
                          </div>
                        )}
                        <span>{art.name}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Top Genres */}
              {discoverData?.popularGenres?.length > 0 && (
                <div className="tf-search-section">
                  <div className="tf-search-section-title">
                    <span>🎧</span> Popular Vibes & Genres
                  </div>
                  <div className="tf-genre-pills">
                    {discoverData.popularGenres.map((g) => (
                      <button
                        key={g.name}
                        type="button"
                        className="tf-genre-pill"
                        onClick={() => {
                          setQuery(g.name);
                          performSearch(g.name);
                        }}
                      >
                        {g.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ── STATE B: QUERY TYPED ── */}
          {query.trim() && (
            <div className="tf-search-results-view">
              {/* Typo Correction Suggestion */}
              {results?.didYouMean && (
                <div className="tf-typo-notice">
                  Did you mean:{' '}
                  <button
                    type="button"
                    className="tf-typo-link"
                    onClick={() => {
                      setQuery(results.didYouMean);
                      performSearch(results.didYouMean);
                    }}
                  >
                    {results.didYouMean}
                  </button>
                </div>
              )}

              {/* Error banner */}
              {error && <div className="tf-search-error">{error}</div>}

              {/* Empty state */}
              {!loading &&
                results &&
                !results.songs?.length &&
                !results.artists?.length &&
                !results.albums?.length && (
                  <div className="tf-search-empty">
                    <div className="tf-empty-icon">⌕</div>
                    <div className="tf-empty-text">No results found for &ldquo;{query}&rdquo;</div>
                    <div className="tf-empty-sub">
                      Please check the spelling or try searching for another artist, song, or album.
                    </div>
                  </div>
                )}

              {/* Top Result + Categories Layout */}
              {results && (results.songs?.length > 0 || results.artists?.length > 0) && (
                <div className="tf-spotify-results-grid">
                  {/* Top Result Card */}
                  {results.topResult && (
                    <div className="tf-top-result-card">
                      <div className="tf-search-section-title">Top Result</div>
                      <div
                        className="tf-top-result-inner"
                        onClick={() => {
                          if (results.topResult.type === 'song') {
                            handlePlaySong(results.topResult, results.songs);
                          } else if (results.topResult.type === 'artist') {
                            handleArtistClick(results.topResult.name);
                          }
                        }}
                      >
                        {results.topResult.coverUrl ? (
                          <img
                            src={results.topResult.coverUrl}
                            alt=""
                            className={`tf-top-cover ${
                              results.topResult.type === 'artist' ? 'is-circle' : ''
                            }`}
                          />
                        ) : (
                          <div
                            className={`tf-top-cover tf-top-fallback ${
                              results.topResult.type === 'artist' ? 'is-circle' : ''
                            }`}
                            style={coverStyle(results.topResult.title || results.topResult.name)}
                          >
                            {initials(results.topResult.title || results.topResult.name)}
                          </div>
                        )}
                        <div className="tf-top-name">
                          {results.topResult.title || results.topResult.name}
                        </div>
                        <div className="tf-top-meta">
                          <span className="tf-type-tag">
                            {results.topResult.type?.toUpperCase()}
                          </span>
                          <span>
                            {results.topResult.artist || `${results.topResult.trackCount || 0} tracks`}
                          </span>
                        </div>
                        <button
                          type="button"
                          className="tf-top-play-btn"
                          aria-label={`Play ${results.topResult.title || results.topResult.name}`}
                        >
                          ▶
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Songs List */}
                  {results.songs?.length > 0 && (
                    <div className="tf-songs-col">
                      <div className="tf-search-section-title">Songs</div>
                      <div className="tf-results-list">
                        {results.songs.slice(0, 4).map((song) => {
                          const isCurrent = current && String(current._id) === String(song._id);
                          return (
                            <div
                              key={song._id || song.id}
                              className={`tf-result-item ${isCurrent ? 'is-active' : ''}`}
                              onClick={() => handlePlaySong(song, results.songs)}
                            >
                              {song.coverUrl ? (
                                <img src={song.coverUrl} alt="" className="tf-item-cover" />
                              ) : (
                                <div className="tf-item-cover tf-item-fallback" style={coverStyle(song.title)}>
                                  {initials(song.title)}
                                </div>
                              )}
                              <div className="tf-item-info">
                                <div className="tf-item-title">{song.title}</div>
                                <div className="tf-item-sub">
                                  {song.artist} {song.genre ? `· ${song.genre}` : ''}
                                </div>
                              </div>
                              <button
                                type="button"
                                className="tf-quick-play-btn"
                                aria-label={`Play ${song.title}`}
                              >
                                {isCurrent && playing ? '❚❚' : '▶'}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Artists Row */}
              {results?.artists?.length > 0 && (
                <div className="tf-search-section" style={{ marginTop: 14 }}>
                  <div className="tf-search-section-title">Artists</div>
                  <div className="tf-artists-search-grid">
                    {results.artists.map((art) => (
                      <div
                        key={art.name}
                        className="tf-artist-card"
                        onClick={() => handleArtistClick(art.name)}
                      >
                        {art.coverUrl ? (
                          <img src={art.coverUrl} alt="" className="tf-artist-avatar" />
                        ) : (
                          <div className="tf-artist-avatar tf-artist-avatar-fallback">
                            {initials(art.name)}
                          </div>
                        )}
                        <div className="tf-artist-card-name">{art.name}</div>
                        <div className="tf-artist-card-sub">
                          Artist · {art.trackCount} {art.trackCount === 1 ? 'track' : 'tracks'}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Albums Row */}
              {results?.albums?.length > 0 && (
                <div className="tf-search-section" style={{ marginTop: 14 }}>
                  <div className="tf-search-section-title">Albums</div>
                  <div className="tf-albums-search-grid">
                    {results.albums.map((alb) => (
                      <div
                        key={alb.name}
                        className="tf-album-card"
                        onClick={() => {
                          setQuery(alb.name);
                          performSearch(alb.name);
                        }}
                      >
                        {alb.coverUrl ? (
                          <img src={alb.coverUrl} alt="" className="tf-album-cover" />
                        ) : (
                          <div className="tf-album-cover tf-album-fallback" style={coverStyle(alb.name)}>
                            {initials(alb.name)}
                          </div>
                        )}
                        <div className="tf-album-card-name">{alb.name}</div>
                        <div className="tf-album-card-sub">
                          {alb.artist} · {alb.trackCount} {alb.trackCount === 1 ? 'track' : 'tracks'}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
