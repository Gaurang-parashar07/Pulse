import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../api/client.js';
import TrackList from '../components/TrackList.jsx';
import { usePlayer } from '../context/PlayerContext.jsx';
import { coverStyle, initials } from '../lib/format.js';

export default function PlaylistDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const { refreshLibraryMeta } = usePlayer();
  const [pl, setPl] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(false);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      setPl(await api.playlist(id));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [id]);

  const removeTrack = async (trackId) => {
    await api.updatePlaylistTracks(id, { remove: [trackId] });
    await load();
  };

  const deletePlaylist = async () => {
    if (!window.confirm(`Delete “${pl.name}”?`)) return;
    setDeleting(true);
    try {
      await api.deletePlaylist(id);
      await refreshLibraryMeta();
      nav('/playlists');
    } catch (err) {
      setError(err.message);
      setDeleting(false);
    }
  };

  if (loading) return <div className="playlist-detail-loading">Loading playlist…</div>;

  if (error && !pl) {
    return (
      <div className="playlist-detail-error">
        <strong>Couldn’t load this playlist</strong>
        <span>{error}</span>
        <button type="button" onClick={load}>Try again</button>
      </div>
    );
  }

  if (!pl) return null;

  const trackCount = pl.tracks?.length || 0;

  return (
    <main className="playlist-detail-page">
      {error && <div className="playlists-alert" role="alert"><span>{error}</span></div>}

      <header className="playlist-detail-hero">
        {pl.cover ? (
          <img src={pl.cover} alt="" className="playlist-detail-cover" />
        ) : (
          <div className="playlist-detail-cover playlist-detail-cover-fallback" style={coverStyle(pl.name)}>
            {initials(pl.name)}
          </div>
        )}

        <div className="playlist-detail-copy">
          <span className="playlist-detail-eyebrow">{pl.isPublic ? 'PUBLIC PLAYLIST' : 'PRIVATE PLAYLIST'}</span>
          <h1>{pl.name}</h1>
          <p>{trackCount} {trackCount === 1 ? 'track' : 'tracks'} in this collection</p>
        </div>

        <button
          type="button"
          className="playlist-delete-button"
          onClick={deletePlaylist}
          disabled={deleting}
        >
          {deleting ? 'Deleting…' : 'Delete playlist'}
        </button>
      </header>

      <section className="playlist-detail-library" aria-label={`${pl.name} tracks`}>
        <div className="playlist-detail-toolbar">
          <div>
            <h2>Tracks</h2>
            <span>{trackCount} total</span>
          </div>
        </div>

        {trackCount === 0 ? (
          <div className="playlists-empty">
            <div className="playlists-empty-icon">+</div>
            <h3>This playlist is empty</h3>
            <p>Open a track menu and add it to this playlist.</p>
          </div>
        ) : (
          <TrackList
            tracks={pl.tracks || []}
            onRemove={removeTrack}
            removeLabel="Remove from playlist"
            variant="playlists"
          />
        )}
      </section>
    </main>
  );
}
