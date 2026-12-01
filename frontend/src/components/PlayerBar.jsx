import { usePlayer } from '../context/PlayerContext.jsx';
import { coverStyle, fmtTime, initials } from '../lib/format.js';

export default function PlayerBar({ onExpandMobile }) {
  const { current, playing, progress, duration, volume, setVolume, toggle, next, prev, seek, toggleLike, liked } =
    usePlayer();

  return (
    <footer className="player-bar">
      <div className="player-inner">
        {/* Tappable song info area — opens mobile Now Playing sheet */}
        <div
          className="now"
          onClick={() => onExpandMobile && onExpandMobile()}
          role="button"
          tabIndex={0}
          aria-label="Open Now Playing"
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') onExpandMobile && onExpandMobile(); }}
          style={{ cursor: 'pointer' }}
        >
          {current?.coverUrl ? (
            <img
              className="cover"
              src={current.coverUrl}
              alt={current.title}
              style={{ objectFit: 'cover' }}
            />
          ) : (
            <div className="cover" style={coverStyle(current?.title || 'pulse')}>
              {initials(current?.title || 'P')}
            </div>
          )}
          <div>
            <div className="title">{current?.title || 'Nothing playing'}</div>
            <div className="meta">
              {current?.artist || 'Pick a track to start'}
              {current?.genre ? ` · ${current.genre}` : ''}
            </div>
          </div>
          {current && (
            <button
              className={`icon-btn ${liked.has(String(current._id)) ? 'on' : ''}`}
              onClick={(e) => { e.stopPropagation(); toggleLike(current._id); }}
            >
              {liked.has(String(current._id)) ? '♥' : '♡'}
            </button>
          )}
        </div>

        <div className="controls">
          <div className="ctrl-row">
            <button className="icon-btn" onClick={prev}>⏮</button>
            <button className="icon-btn play" onClick={toggle} disabled={!current}>
              {playing ? '❚❚' : '▶'}
            </button>
            <button className="icon-btn" onClick={next}>⏭</button>
          </div>
          <div className="row" style={{ width: '100%', justifyContent: 'center' }}>
            <span className="meta">{fmtTime(progress)}</span>
            <input
              className="seek"
              type="range"
              min="0"
              max="1"
              step="0.001"
              value={duration ? progress / duration : 0}
              onChange={(e) => seek(Number(e.target.value))}
            />
            <span className="meta">{fmtTime(duration)}</span>
          </div>
        </div>

        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <span className="meta">Vol</span>
          <input
            className="vol"
            type="range"
            min="0"
            max="1"
            step="0.01"
            value={volume}
            onChange={(e) => setVolume(Number(e.target.value))}
          />
        </div>
      </div>
    </footer>
  );
}
