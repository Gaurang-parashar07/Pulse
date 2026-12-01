import { useEffect, useMemo, useState } from 'react';
import { api } from '../api/client.js';
import { usePlayer } from '../context/PlayerContext.jsx';
import { coverStyle, initials } from '../lib/format.js';

export default function History() {
  const { current, playing, playTrack, liked, toggleLike } = usePlayer();
  const [items, setItems] = useState([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadHistory = async () => {
    setLoading(true);
    setError('');
    try {
      const history = await api.history();
      const ids = [...new Set(history.map((entry) => entry.trackId))];
      const tracks = ids.length ? await api.tracks({ ids: ids.join(',') }) : [];
      const byId = Object.fromEntries(tracks.map((track) => [String(track._id), track]));
      setItems(history.map((entry) => ({
        ...entry,
        track: byId[String(entry.trackId)] || {
          _id: entry.trackId,
          title: 'Unknown track',
          artist: 'Removed',
        },
      })));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadHistory();
  }, []);

  const filteredItems = useMemo(() => {
    const search = query.trim().toLowerCase();
    if (!search) return items;
    return items.filter((item) =>
      [item.track?.title, item.track?.artist, item.track?.album, item.track?.genre]
        .filter(Boolean)
        .some((value) => value.toLowerCase().includes(search))
    );
  }, [items, query]);

  const formatPlayedAt = (value) => {
    if (!value) return '';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';

    const today = new Date();
    const sameDay = date.toDateString() === today.toDateString();
    const yesterday = new Date(today);
    yesterday.setDate(today.getDate() - 1);

    const time = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    if (sameDay) return `Today at ${time}`;
    if (date.toDateString() === yesterday.toDateString()) return `Yesterday at ${time}`;
    return date.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
  };

  return (
    <main className="history-page">
      <header className="history-hero">
        <div className="history-hero-icon">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="9" />
            <path d="M12 7v5l3.5 2" />
          </svg>
        </div>
        <div>
          <span className="history-eyebrow">ACTIVITY</span>
          <h1>Listening history</h1>
          <p>{items.length} recent {items.length === 1 ? 'play' : 'plays'} recorded</p>
        </div>
      </header>

      <section className="history-library" aria-label="Listening history library">
        <div className="history-toolbar">
          <div className="history-toolbar-title">
            <span>Recently played</span>
            <small>Latest 20 tracks</small>
          </div>

          {items.length > 0 && (
            <label className="history-search">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-4-4" />
              </svg>
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search history"
                aria-label="Search listening history"
              />
            </label>
          )}
        </div>

        {error && (
          <div className="history-state history-error" role="alert">
            <strong>Couldn’t load your history</strong>
            <span>{error}</span>
            <button type="button" onClick={loadHistory}>Try again</button>
          </div>
        )}

        {loading && !error && (
          <div className="history-loading" aria-label="Loading listening history">
            {[1, 2, 3, 4, 5].map((item) => (
              <div className="history-skeleton" key={item}>
                <span />
                <div><i /><i /></div>
                <b />
              </div>
            ))}
          </div>
        )}

        {!loading && !error && items.length === 0 && (
          <div className="history-state">
            <div className="history-state-icon">◷</div>
            <h3>No listening history yet</h3>
            <p>Tracks you play will appear here.</p>
          </div>
        )}

        {!loading && !error && items.length > 0 && filteredItems.length === 0 && (
          <div className="history-state">
            <div className="history-state-icon">⌕</div>
            <h3>No matches found</h3>
            <p>Try another title or artist.</p>
          </div>
        )}

        {!loading && !error && filteredItems.length > 0 && (
          <div className="history-list">
            {filteredItems.map((item, index) => {
              const track = item.track;
              const active = current && String(current._id) === String(track._id);
              const isLiked = liked.has(String(track._id));

              return (
                <article className={`history-row ${active ? 'active' : ''}`} key={item._id || `${track._id}-${item.playedAt}`}>
                  <span className="history-index">{index + 1}</span>

                  {track.coverUrl ? (
                    <img
                      className="history-cover"
                      src={track.coverUrl}
                      alt=""
                      loading="lazy"
                    />
                  ) : (
                    <div className="history-cover history-cover-fallback" style={coverStyle(track.title)}>
                      {initials(track.title)}
                    </div>
                  )}

                  <div className="history-track-info">
                    <strong>{track.title}</strong>
                    <span>{track.artist || 'Unknown artist'}{track.album ? ` · ${track.album}` : ''}</span>
                  </div>

                  <time className="history-time" dateTime={item.playedAt}>
                    {formatPlayedAt(item.playedAt)}
                  </time>

                  <button
                    type="button"
                    className="history-play-button"
                    onClick={() => playTrack(track, filteredItems.map((entry) => entry.track))}
                    aria-label={`${active && playing ? 'Pause' : 'Play'} ${track.title}`}
                  >
                    {active && playing ? '❚❚' : '▶'}
                  </button>

                  <button
                    type="button"
                    className={`history-like-button ${isLiked ? 'liked' : ''}`}
                    onClick={() => toggleLike(track._id)}
                    aria-label={`${isLiked ? 'Unlike' : 'Like'} ${track.title}`}
                  >
                    {isLiked ? '♥' : '♡'}
                  </button>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}
