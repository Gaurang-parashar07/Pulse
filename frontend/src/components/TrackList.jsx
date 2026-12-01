import { memo, useEffect, useRef, useState } from 'react';
import { usePlayer } from '../context/PlayerContext.jsx';
import { coverStyle, initials } from '../lib/format.js';

function TrackList({ tracks = [], onRemove, removeLabel = 'Remove from playlist', variant = 'default' }) {
  const { current, playing, playTrack, liked, toggleLike, playlists, addToPlaylist } = usePlayer();
  const [openFor, setOpenFor] = useState(null);
  const [note, setNote] = useState('');
  const noteTimerRef = useRef(null);

  useEffect(() => () => clearTimeout(noteTimerRef.current), []);

  if (!tracks.length) {
    return <p className="sub">No tracks available yet.</p>;
  }

  return (
    <div className={`track-list ${variant === 'liked' ? 'liked-track-list' : ''}`}>
      {tracks.map((track, index) => {
        const active = current && String(current._id) === String(track._id);
        const isLiked = liked.has(String(track._id));
        return (
          <div key={track._id} className={`track ${active ? 'active' : ''}`}>
            {variant === 'liked' && <span className="liked-track-index">{index + 1}</span>}
            {track.coverUrl ? (
              <img
                className="cover"
                src={track.coverUrl}
                alt=""
                loading="lazy"
                style={{ objectFit: 'cover', borderRadius: 8 }}
              />
            ) : (
              <div className="cover" style={coverStyle(track.title)}>
                {initials(track.title)}
              </div>
            )}
            <div className="liked-track-meta">
              <div className="title">{track.title}</div>
              <div className="meta">
                {track.artist}
                {track.album ? ` · ${track.album}` : ''}
                {track.genre ? ` · ${track.genre}` : ''}
              </div>
            </div>
            <button
              className="icon-btn play"
              onClick={() => playTrack(track, tracks)}
              title={active && playing ? 'Pause' : 'Play'}
              aria-label={`${active && playing ? 'Pause' : 'Play'} ${track.title}`}
            >
              {active && playing ? '❚❚' : '▶'}
            </button>
            <button
              className={`icon-btn ${isLiked ? 'on' : ''}`}
              onClick={() => {
                toggleLike(track._id);
                if (variant === 'liked') onRemove?.(track._id);
              }}
              title={variant === 'liked' ? removeLabel : 'Like'}
              aria-label={variant === 'liked' ? `${removeLabel}: ${track.title}` : `Like ${track.title}`}
            >
              {isLiked ? '♥' : '♡'}
            </button>
            <div className="rel">
              <button
                className="icon-btn"
                onClick={() => setOpenFor(openFor === track._id ? null : track._id)}
                aria-label={`More options for ${track.title}`}
              >
                ···
              </button>
              {openFor === track._id && (
                <div className="menu">
                  {playlists.length === 0 && <button disabled>No playlists yet</button>}
                  {playlists.map((pl) => (
                    <button
                      key={pl._id}
                      onClick={async () => {
                        await addToPlaylist(pl._id, track._id);
                        setNote(`Added to ${pl.name}`);
                        setOpenFor(null);
                        clearTimeout(noteTimerRef.current);
                        noteTimerRef.current = setTimeout(() => setNote(''), 1800);
                      }}
                    >
                      Add to {pl.name}
                    </button>
                  ))}
                  {onRemove && variant !== 'liked' && (
                    <button onClick={() => { onRemove(track._id); setOpenFor(null); }}>
                      {removeLabel}
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        );
      })}
      {note && <div className="success">{note}</div>}
    </div>
  );
}

export default memo(TrackList);
