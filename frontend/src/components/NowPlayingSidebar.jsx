import { useState, useRef, useEffect } from 'react';
import { usePlayer } from '../context/PlayerContext.jsx';
import { coverStyle, fmtTime, initials } from '../lib/format.js';

export default function NowPlayingSidebar({ defaultTrack = null, tracks = [], onSelectArtist }) {
  const {
    current,
    playing,
    progress,
    duration,
    volume,
    setVolume,
    toggle,
    next,
    prev,
    seek,
    liked,
    toggleLike,
    playTrack,
    playlists,
    addToPlaylist,
  } = usePlayer();

  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState(false);
  const [showPlaylistMenu, setShowPlaylistMenu] = useState(false);
  const [playlistNote, setPlaylistNote] = useState('');
  const noteTimerRef = useRef(null);
  const menuRef = useRef(null);

  // If nothing is playing, fall back to defaultTrack or first track
  const activeTrack = current || defaultTrack || (tracks && tracks.length ? tracks[0] : null);
  const isLiked = activeTrack ? liked.has(String(activeTrack._id)) : false;

  // Close playlist dropdown on click outside
  useEffect(() => {
    const handleOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setShowPlaylistMenu(false);
      }
    };
    if (showPlaylistMenu) {
      document.addEventListener('mousedown', handleOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      clearTimeout(noteTimerRef.current);
    };
  }, [showPlaylistMenu]);

  if (!activeTrack) {
    return (
      <aside className="tf-side-col">
        <div className="tf-card tf-now-playing-card">
          <div className="tf-card-title">Now Playing</div>
          <div className="tf-np-empty">Select a track from the library to start playing.</div>
        </div>
      </aside>
    );
  }

  const handlePlayActive = () => {
    if (!current && activeTrack) {
      playTrack(activeTrack, tracks);
    } else {
      toggle();
    }
  };

  const handleAddTrackToPlaylist = async (plId, plName) => {
    if (!activeTrack) return;
    try {
      await addToPlaylist(plId, activeTrack._id);
      setPlaylistNote(`Added to ${plName}`);
      setShowPlaylistMenu(false);
      clearTimeout(noteTimerRef.current);
      noteTimerRef.current = setTimeout(() => setPlaylistNote(''), 2000);
    } catch {
      /* ignore */
    }
  };

  const currentProgressRatio = duration ? Math.min(Math.max(progress / duration, 0), 1) : 0;

  return (
    <aside className="tf-side-col" aria-label="Now Playing & Artist Info">
      {/* ── 1. NOW PLAYING CARD ── */}
      <div className="tf-card tf-now-playing-card">
        <div className="tf-np-header">
          <span className="tf-np-header-title">Now Playing</span>
        </div>

        {/* Large Song Cover Art */}
        <div className="tf-np-cover-wrap">
          {activeTrack.coverUrl ? (
            <img
              src={activeTrack.coverUrl}
              alt={activeTrack.title}
              className="tf-np-cover-img"
              loading="lazy"
            />
          ) : (
            <div className="tf-np-cover-fallback" style={coverStyle(activeTrack.title)}>
              {initials(activeTrack.title)}
            </div>
          )}
        </div>

        {/* Track Title, Artist & Actions Row */}
        <div className="tf-np-info-row">
          <div className="tf-np-text-group">
            <h3 className="tf-np-song-title" title={activeTrack.title}>
              {activeTrack.title}
            </h3>
            <p className="tf-np-artist-name">
              <span
                className="tf-np-artist-link"
                onClick={() => onSelectArtist && onSelectArtist(activeTrack.artist)}
                title="Search this artist"
              >
                {activeTrack.artist}
              </span>
              {activeTrack.genre ? (
                <>
                  <span className="tf-np-dot">•</span>
                  <span className="tf-np-genre-pill">{activeTrack.genre}</span>
                </>
              ) : activeTrack.album ? (
                <>
                  <span className="tf-np-dot">•</span>
                  <span>{activeTrack.album}</span>
                </>
              ) : null}
            </p>
          </div>

          {/* Action Buttons: Like & Add to Playlist */}
          <div className="tf-np-actions" ref={menuRef}>
            <button
              type="button"
              className={`tf-np-icon-btn ${isLiked ? 'is-liked' : ''}`}
              onClick={() => toggleLike(activeTrack._id)}
              aria-label={isLiked ? 'Remove from liked' : 'Save to liked'}
              title={isLiked ? 'Unlike' : 'Like'}
            >
              {isLiked ? (
                <svg width="20" height="20" viewBox="0 0 24 24" fill="#a78bfa" stroke="#a78bfa" strokeWidth="2">
                  <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78L12 21.23l8.84-8.84a5.5 5.5 0 0 0 0-7.78z" />
                </svg>
              ) : (
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78L12 21.23l8.84-8.84a5.5 5.5 0 0 0 0-7.78z" />
                </svg>
              )}
            </button>

            <button
              type="button"
              className="tf-np-icon-btn"
              onClick={() => setShowPlaylistMenu(!showPlaylistMenu)}
              aria-label="Add to playlist"
              title="Add to playlist"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="10" />
                <line x1="12" y1="8" x2="12" y2="16" />
                <line x1="8" y1="12" x2="16" y2="12" />
              </svg>
            </button>

            {/* Quick Playlist Menu */}
            {showPlaylistMenu && (
              <div className="tf-np-playlist-dropdown">
                <div className="tf-np-pl-title">Add to Playlist</div>
                {playlists && playlists.length ? (
                  playlists.map((pl) => (
                    <button
                      key={pl._id}
                      type="button"
                      className="tf-np-pl-item"
                      onClick={() => handleAddTrackToPlaylist(pl._id, pl.name)}
                    >
                      {pl.name}
                    </button>
                  ))
                ) : (
                  <div className="tf-np-pl-empty">No playlists created yet</div>
                )}
              </div>
            )}
          </div>
        </div>

        {playlistNote && <div className="tf-np-note">{playlistNote}</div>}

        {/* ── Progress Bar & Timestamps ── */}
        <div className="tf-np-progress-box">
          <div className="tf-np-timeline">
            <span className="tf-np-time">{fmtTime(progress)}</span>
            <input
              type="range"
              className="tf-np-slider"
              min="0"
              max="1"
              step="0.001"
              value={currentProgressRatio}
              onChange={(e) => seek(Number(e.target.value))}
              aria-label="Playback seek progress"
              style={{
                background: `linear-gradient(to right, #8b5cf6 ${currentProgressRatio * 100}%, rgba(255, 255, 255, 0.15) ${currentProgressRatio * 100}%)`,
              }}
            />
            <span className="tf-np-time">{fmtTime(duration)}</span>
          </div>
        </div>

        {/* ── Playback Controls: Shuffle, Prev, Play/Pause, Next, Repeat ── */}
        <div className="tf-np-controls-row">
          <button
            type="button"
            className={`tf-np-ctrl-btn ${shuffle ? 'is-active' : ''}`}
            onClick={() => setShuffle(!shuffle)}
            title="Shuffle"
            aria-label="Toggle shuffle"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="16 3 21 3 21 8" />
              <line x1="4" y1="20" x2="21" y2="3" />
              <polyline points="21 16 21 21 16 21" />
              <line x1="15" y1="15" x2="21" y2="21" />
              <line x1="4" y1="4" x2="9" y2="9" />
            </svg>
          </button>

          <button
            type="button"
            className="tf-np-ctrl-btn"
            onClick={prev}
            title="Previous track"
            aria-label="Previous track"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
              <polygon points="19 20 9 12 19 4 19 20" />
              <line x1="5" y1="19" x2="5" y2="5" stroke="currentColor" strokeWidth="2.5" />
            </svg>
          </button>

          {/* Big White Circular Play/Pause Button */}
          <button
            type="button"
            className="tf-np-main-play-btn"
            onClick={handlePlayActive}
            title={playing ? 'Pause' : 'Play'}
            aria-label={playing ? 'Pause' : 'Play'}
          >
            {playing ? (
              <svg width="22" height="22" viewBox="0 0 24 24" fill="#000">
                <rect x="6" y="4" width="4" height="16" rx="1" />
                <rect x="14" y="4" width="4" height="16" rx="1" />
              </svg>
            ) : (
              <svg width="22" height="22" viewBox="0 0 24 24" fill="#000" style={{ transform: 'translateX(1px)' }}>
                <polygon points="5 3 19 12 5 21 5 3" />
              </svg>
            )}
          </button>

          <button
            type="button"
            className="tf-np-ctrl-btn"
            onClick={next}
            title="Next track"
            aria-label="Next track"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
              <polygon points="5 4 15 12 5 20 5 4" />
              <line x1="19" y1="5" x2="19" y2="19" stroke="currentColor" strokeWidth="2.5" />
            </svg>
          </button>

          <button
            type="button"
            className={`tf-np-ctrl-btn ${repeat ? 'is-active' : ''}`}
            onClick={() => setRepeat(!repeat)}
            title="Repeat"
            aria-label="Toggle repeat"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="17 1 21 5 17 9" />
              <path d="M3 11V9a4 4 0 0 1 4-4h14" />
              <polyline points="7 23 3 19 7 15" />
              <path d="M21 13v2a4 4 0 0 1-4 4H3" />
            </svg>
          </button>
        </div>

        {/* ── Volume Slider ── */}
        <div className="tf-np-volume-row">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="tf-np-vol-icon">
            <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
            <path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07" />
          </svg>
          <input
            type="range"
            className="tf-np-vol-slider"
            min="0"
            max="1"
            step="0.01"
            value={volume}
            onChange={(e) => setVolume(Number(e.target.value))}
            aria-label="Adjust volume"
            style={{
              background: `linear-gradient(to right, #8b5cf6 ${volume * 100}%, rgba(255, 255, 255, 0.15) ${volume * 100}%)`,
            }}
          />
        </div>
      </div>

      {/* ── 2. ABOUT THE ARTIST CARD ── */}
      <div className="tf-card tf-about-artist-card">
        <div className="tf-np-header" style={{ marginBottom: 14 }}>
          <span className="tf-np-header-title">About the Artist</span>
        </div>

        <div className="tf-artist-banner-wrap">
          {activeTrack.coverUrl ? (
            <img
              src={activeTrack.coverUrl}
              alt={activeTrack.artist}
              className="tf-artist-banner-img"
              loading="lazy"
            />
          ) : (
            <div className="tf-artist-banner-fallback" style={coverStyle(activeTrack.artist)}>
              {initials(activeTrack.artist)}
            </div>
          )}
          <div className="tf-artist-banner-overlay">
            <div className="tf-artist-banner-name">{activeTrack.artist}</div>
            <div className="tf-artist-banner-sub">
              {activeTrack.genre || 'Trending Artist'} • TuneFlow Verified
            </div>
          </div>
        </div>

        <div className="tf-artist-body">
          <p className="tf-artist-desc">
            Explore more tracks, albums, and upcoming hits by {activeTrack.artist} on TuneFlow.
          </p>
          <button
            type="button"
            className="tf-artist-view-btn"
            onClick={() => onSelectArtist && onSelectArtist(activeTrack.artist)}
          >
            Explore {activeTrack.artist}
          </button>
        </div>
      </div>
    </aside>
  );
}
