import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client.js';
import { usePlayer } from '../context/PlayerContext.jsx';
import { coverStyle, initials } from '../lib/format.js';

export default function Playlists() {
  const { refreshLibraryMeta } = usePlayer();
  const [lists, setLists] = useState([]);
  const [name, setName] = useState('');
  const [isPublic, setIsPublic] = useState(false);
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      setLists(await api.playlists());
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const filteredLists = useMemo(() => {
    const search = query.trim().toLowerCase();
    if (!search) return lists;
    return lists.filter((playlist) => playlist.name?.toLowerCase().includes(search));
  }, [lists, query]);

  const create = async (event) => {
    event.preventDefault();
    setCreating(true);
    setError('');
    try {
      await api.createPlaylist({ name: name.trim(), isPublic });
      setName('');
      setIsPublic(false);
      await load();
      await refreshLibraryMeta();
    } catch (err) {
      setError(err.message);
    } finally {
      setCreating(false);
    }
  };

  return (
    <main className="playlists-page">
      <header className="playlists-hero">
        <div className="playlists-hero-copy">
          <span className="playlists-eyebrow">YOUR LIBRARY</span>
          <h1>Playlists</h1>
          <p>{lists.length} {lists.length === 1 ? 'collection' : 'collections'} created</p>
        </div>
        <div className="playlists-hero-icon" aria-hidden="true">
          <span /><span /><span />
        </div>
      </header>

      <section className="playlist-create-card" aria-labelledby="create-playlist-title">
        <div className="playlist-create-heading">
          <div>
            <span>NEW COLLECTION</span>
            <h2 id="create-playlist-title">Create playlist</h2>
          </div>
        </div>

        <form className="playlist-create-form" onSubmit={create}>
          <label className="playlist-name-field">
            <span>Playlist name</span>
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="My favorite songs"
              maxLength={80}
              required
            />
          </label>

          <label className="playlist-public-toggle">
            <input
              type="checkbox"
              checked={isPublic}
              onChange={(event) => setIsPublic(event.target.checked)}
            />
            <span className="playlist-toggle-switch" />
            <span>
              <strong>Public playlist</strong>
              <small>Visible to other listeners</small>
            </span>
          </label>

          <button className="playlist-create-button" disabled={creating || !name.trim()}>
            {creating ? 'Creating…' : 'Create playlist'}
          </button>
        </form>
      </section>

      {error && (
        <div className="playlists-alert" role="alert">
          <span>{error}</span>
          <button type="button" onClick={load}>Retry</button>
        </div>
      )}

      <section className="playlists-library" aria-label="Your playlists">
        <div className="playlists-toolbar">
          <div>
            <h2>Your playlists</h2>
            <span>{filteredLists.length} shown</span>
          </div>

          {lists.length > 0 && (
            <label className="playlists-search">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-4-4" />
              </svg>
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search playlists"
                aria-label="Search playlists"
              />
            </label>
          )}
        </div>

        {loading ? (
          <div className="playlists-loading">
            {[1, 2, 3, 4].map((item) => (
              <div className="playlist-skeleton" key={item}><span /><i /><i /></div>
            ))}
          </div>
        ) : lists.length === 0 ? (
          <div className="playlists-empty">
            <div className="playlists-empty-icon">+</div>
            <h3>Create your first playlist</h3>
            <p>Group favorite tracks into a collection.</p>
          </div>
        ) : filteredLists.length === 0 ? (
          <div className="playlists-empty">
            <div className="playlists-empty-icon">⌕</div>
            <h3>No playlists found</h3>
            <p>Try another playlist name.</p>
          </div>
        ) : (
          <div className="playlists-grid">
            {filteredLists.map((playlist) => (
              <Link
                key={playlist._id}
                className="playlist-card"
                to={`/playlists/${playlist._id}`}
              >
                {playlist.cover ? (
                  <img src={playlist.cover} alt="" className="playlist-card-cover" loading="lazy" />
                ) : (
                  <div className="playlist-card-cover playlist-card-fallback" style={coverStyle(playlist.name)}>
                    {initials(playlist.name)}
                  </div>
                )}

                <div className="playlist-card-info">
                  <strong>{playlist.name}</strong>
                  <span>{playlist.tracks?.length || 0} tracks · {playlist.isPublic ? 'Public' : 'Private'}</span>
                </div>

                <span className="playlist-card-arrow" aria-hidden="true">→</span>
              </Link>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
