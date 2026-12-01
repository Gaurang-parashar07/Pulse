import { useEffect, useMemo, useState } from 'react';
import { api } from '../api/client.js';
import TrackList from '../components/TrackList.jsx';

export default function Liked() {
  const [tracks, setTracks] = useState([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api.liked();
      setTracks(data.tracks || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const filteredTracks = useMemo(() => {
    const search = query.trim().toLowerCase();
    if (!search) return tracks;
    return tracks.filter((track) =>
      [track.title, track.artist, track.album, track.genre]
        .filter(Boolean)
        .some((value) => value.toLowerCase().includes(search))
    );
  }, [tracks, query]);

  const removeTrack = (trackId) => {
    setTracks((current) => current.filter((track) => String(track._id) !== String(trackId)));
  };

  return (
    <main className="liked-page">
      <header className="liked-hero">
        <div className="liked-cover">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78L12 21.23l8.84-8.84a5.5 5.5 0 0 0 0-7.78Z" />
          </svg>
        </div>

        <div className="liked-hero-copy">
          <span className="liked-eyebrow">PLAYLIST</span>
          <h1>Liked songs</h1>
          <p>{tracks.length} {tracks.length === 1 ? 'song' : 'songs'} saved from TuneFlow</p>
        </div>
      </header>

      <section className="liked-library" aria-label="Liked songs library">
        <div className="liked-toolbar">
          <div className="liked-title-row">
            <span className="liked-title-icon">♥</span>
            <h2>Your collection</h2>
          </div>

          {tracks.length > 0 && (
            <label className="liked-search">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-4-4" />
              </svg>
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search liked songs"
                aria-label="Search liked songs"
              />
            </label>
          )}
        </div>

        {error && (
          <div className="liked-state liked-error" role="alert">
            <strong>Couldn’t load your liked songs</strong>
            <span>{error}</span>
            <button type="button" onClick={load}>Try again</button>
          </div>
        )}

        {loading && !error && (
          <div className="liked-loading" aria-label="Loading liked songs">
            {[1, 2, 3, 4].map((item) => (
              <div className="liked-skeleton" key={item}>
                <span />
                <div><i /><i /></div>
              </div>
            ))}
          </div>
        )}

        {!loading && !error && tracks.length === 0 && (
          <div className="liked-state">
            <div className="liked-state-icon">♡</div>
            <h3>No liked songs yet</h3>
            <p>Tap the heart on any track to save it here.</p>
          </div>
        )}

        {!loading && !error && tracks.length > 0 && filteredTracks.length === 0 && (
          <div className="liked-state">
            <div className="liked-state-icon">⌕</div>
            <h3>No matches found</h3>
            <p>Try another title, artist, album, or genre.</p>
          </div>
        )}

        {!loading && !error && filteredTracks.length > 0 && (
          <TrackList
            tracks={filteredTracks}
            onRemove={removeTrack}
            removeLabel="Remove from liked songs"
            variant="liked"
          />
        )}
      </section>
    </main>
  );
}
