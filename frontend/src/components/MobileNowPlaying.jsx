/* src/components/MobileNowPlaying.jsx
 * Full-screen mobile "Now Playing" sheet — slides up from the bottom
 * when the user taps the mini PlayerBar on a phone.
 */
import { useState, useRef, useEffect } from 'react';
import { usePlayer } from '../context/PlayerContext.jsx';
import { coverStyle, fmtTime, initials } from '../lib/format.js';

export default function MobileNowPlaying({ open, onClose, tracks = [] }) {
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
  const noteTimer = useRef(null);
  const menuRef = useRef(null);

  // Lock body scroll while sheet is open
  useEffect(() => {
    if (open) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => { document.body.style.overflow = ''; };
  }, [open]);

  // Close playlist dropdown on outside click
  useEffect(() => {
    const handler = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setShowPlaylistMenu(false);
      }
    };
    if (showPlaylistMenu) document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [showPlaylistMenu]);

  if (!open) return null;

  const track = current || (tracks && tracks[0]) || null;
  if (!track) return null;

  const isLiked = liked.has(String(track._id));
  const progressRatio = duration ? Math.min(Math.max(progress / duration, 0), 1) : 0;

  const handlePlayPause = () => {
    if (!current && track) {
      playTrack(track, tracks);
    } else {
      toggle();
    }
  };

  const handleAddToPlaylist = async (plId, plName) => {
    try {
      await addToPlaylist(plId, track._id);
      setPlaylistNote(`Added to ${plName}`);
      setShowPlaylistMenu(false);
      clearTimeout(noteTimer.current);
      noteTimer.current = setTimeout(() => setPlaylistNote(''), 2000);
    } catch { /* ignore */ }
  };

  return (
    <>
      {/* Backdrop */}
      <div className="mnp-backdrop" onClick={onClose} aria-hidden="true" />

      {/* Sheet */}
      <div className="mnp-sheet" role="dialog" aria-label="Now Playing" aria-modal="true">
        {/* Handle bar + close */}
        <div className="mnp-top-row">
          <div className="mnp-handle" />
          <button className="mnp-close-btn" onClick={onClose} aria-label="Close Now Playing">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
              <path d="M18 6L6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="mnp-heading">Now Playing</div>

        {/* Large Cover Art */}
        <div className="mnp-cover-wrap">
          {track.coverUrl ? (
            <img src={track.coverUrl} alt={track.title} className="mnp-cover-img" />
          ) : (
            <div className="mnp-cover-fallback" style={coverStyle(track.title)}>
              {initials(track.title)}
            </div>
          )}
        </div>

        {/* Song Info + Like/Add Row */}
        <div className="mnp-info-row">
          <div className="mnp-info-text">
            <div className="mnp-title" title={track.title}>{track.title}</div>
            <div className="mnp-artist">
              {track.artist}
              {track.genre ? <span className="mnp-genre-pill">{track.genre}</span> : null}
            </div>
          </div>
          <div className="mnp-info-actions" ref={menuRef}>
            {/* Like button */}
            <button
              className={`mnp-icon-btn ${isLiked ? 'is-liked' : ''}`}
              onClick={() => toggleLike(track._id)}
              aria-label={isLiked ? 'Unlike' : 'Like'}
            >
              <svg width="22" height="22" viewBox="0 0 24 24" fill={isLiked ? '#a855f7' : 'none'} stroke={isLiked ? '#a855f7' : 'currentColor'} strokeWidth="2">
                <path d="M20.8 4.6a5.5 5.5 0 00-7.8 0L12 5.6l-1-1a5.5 5.5 0 00-7.8 7.8l1 1L12 21l7.8-7.8 1-1a5.5 5.5 0 000-7.8z" />
              </svg>
            </button>

            {/* Add to playlist */}
            <button
              className="mnp-icon-btn"
              onClick={() => setShowPlaylistMenu((v) => !v)}
              aria-label="Add to playlist"
            >
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="10" />
                <line x1="12" y1="8" x2="12" y2="16" />
                <line x1="8" y1="12" x2="16" y2="12" />
              </svg>
            </button>

            {showPlaylistMenu && (
              <div className="mnp-playlist-dropdown">
                {playlists.length === 0 && (
                  <div className="mnp-dropdown-empty">No playlists yet</div>
                )}
                {playlists.map((pl) => (
                  <button
                    key={pl._id}
                    className="mnp-dropdown-item"
                    onClick={() => handleAddToPlaylist(pl._id, pl.name)}
                  >
                    {pl.name}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {playlistNote && <div className="mnp-playlist-note">{playlistNote}</div>}

        {/* Progress Bar */}
        <div className="mnp-progress-wrap">
          <input
            type="range"
            className="mnp-seek-slider"
            min="0" max="1" step="0.001"
            value={progressRatio}
            onChange={(e) => seek(Number(e.target.value))}
            aria-label="Seek"
            style={{
              background: `linear-gradient(to right, #a855f7 ${progressRatio * 100}%, rgba(255,255,255,0.15) ${progressRatio * 100}%)`,
            }}
          />
          <div className="mnp-time-row">
            <span>{fmtTime(progress)}</span>
            <span>{fmtTime(duration)}</span>
          </div>
        </div>

        {/* Playback Controls */}
        <div className="mnp-controls-row">
          {/* Shuffle */}
          <button
            className={`mnp-ctrl-btn ${shuffle ? 'is-active' : ''}`}
            onClick={() => setShuffle((v) => !v)}
            aria-label="Shuffle"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="16 3 21 3 21 8" />
              <line x1="4" y1="20" x2="21" y2="3" />
              <polyline points="21 16 21 21 16 21" />
              <line x1="15" y1="15" x2="21" y2="21" />
              <line x1="4" y1="4" x2="9" y2="9" />
            </svg>
          </button>

          {/* Prev */}
          <button className="mnp-ctrl-btn" onClick={prev} aria-label="Previous">
            <svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor">
              <polygon points="19 20 9 12 19 4 19 20" />
              <line x1="5" y1="19" x2="5" y2="5" stroke="currentColor" strokeWidth="2.5" />
            </svg>
          </button>

          {/* Big Play/Pause */}
          <button className="mnp-play-btn" onClick={handlePlayPause} aria-label={playing ? 'Pause' : 'Play'}>
            {playing ? (
              <svg width="28" height="28" viewBox="0 0 24 24" fill="#000">
                <rect x="6" y="4" width="4" height="16" rx="1" />
                <rect x="14" y="4" width="4" height="16" rx="1" />
              </svg>
            ) : (
              <svg width="28" height="28" viewBox="0 0 24 24" fill="#000" style={{ transform: 'translateX(2px)' }}>
                <polygon points="5 3 19 12 5 21 5 3" />
              </svg>
            )}
          </button>

          {/* Next */}
          <button className="mnp-ctrl-btn" onClick={next} aria-label="Next">
            <svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor">
              <polygon points="5 4 15 12 5 20 5 4" />
              <line x1="19" y1="5" x2="19" y2="19" stroke="currentColor" strokeWidth="2.5" />
            </svg>
          </button>

          {/* Repeat */}
          <button
            className={`mnp-ctrl-btn ${repeat ? 'is-active' : ''}`}
            onClick={() => setRepeat((v) => !v)}
            aria-label="Repeat"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="17 1 21 5 17 9" />
              <path d="M3 11V9a4 4 0 014-4h14" />
              <polyline points="7 23 3 19 7 15" />
              <path d="M21 13v2a4 4 0 01-4 4H3" />
            </svg>
          </button>
        </div>

        {/* Volume Slider */}
        <div className="mnp-volume-row">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
          </svg>
          <input
            type="range"
            className="mnp-vol-slider"
            min="0" max="1" step="0.01"
            value={volume}
            onChange={(e) => setVolume(Number(e.target.value))}
            aria-label="Volume"
            style={{
              background: `linear-gradient(to right, #a855f7 ${volume * 100}%, rgba(255,255,255,0.15) ${volume * 100}%)`,
            }}
          />
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
            <path d="M15.54 8.46a5 5 0 010 7.07M19.07 4.93a10 10 0 010 14.14" />
          </svg>
        </div>

        {/* About the Artist mini section */}
        {track.artist && (
          <div className="mnp-about-artist">
            <div className="mnp-about-label">About the Artist</div>
            <div className="mnp-about-row">
              {track.coverUrl ? (
                <img src={track.coverUrl} alt={track.artist} className="mnp-about-avatar" />
              ) : (
                <div className="mnp-about-avatar mnp-about-avatar-fallback" style={coverStyle(track.artist)}>
                  {initials(track.artist)}
                </div>
              )}
              <div className="mnp-about-text">
                <div className="mnp-about-name">{track.artist}</div>
                <div className="mnp-about-sub">{track.genre || 'TuneFlow Artist'} · Verified</div>
              </div>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
