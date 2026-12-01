import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api/client.js';

export default function Upload() {
  const nav = useNavigate();
  const [file, setFile] = useState(null);
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [album, setAlbum] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (!file) return setError('Choose an audio file first');
    setBusy(true);
    setError('');
    try {
      const form = new FormData();
      form.append('audio', file);
      form.append('title', title);
      form.append('artist', artist);
      form.append('album', album);
      await api.uploadTrack(form);
      nav('/');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <h1>Upload a track</h1>
      <p className="sub">mp3, m4a, wav, ogg or flac · max 20 MB · Range streaming for seeking.</p>
      <form className="card" style={{ maxWidth: 560 }} onSubmit={submit}>
        {error && <div className="error">{error}</div>}
        <label className="drop">
          {file ? file.name : 'Drop or choose an audio file'}
          <input
            type="file"
            accept=".mp3,.m4a,.wav,.ogg,.flac,audio/*"
            hidden
            onChange={(e) => setFile(e.target.files?.[0] || null)}
          />
        </label>
        <label>Title</label>
        <input value={title} onChange={(e) => setTitle(e.target.value)} required />
        <label>Artist</label>
        <input value={artist} onChange={(e) => setArtist(e.target.value)} placeholder="defaults to your username" />
        <label>Album</label>
        <input value={album} onChange={(e) => setAlbum(e.target.value)} />
        <div style={{ marginTop: 18 }}>
          <button className="btn" disabled={busy}>{busy ? 'Uploading…' : 'Publish track'}</button>
        </div>
      </form>
    </div>
  );
}
