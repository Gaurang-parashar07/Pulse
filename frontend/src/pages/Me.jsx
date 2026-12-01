import { Link } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { initials } from '../lib/format.js';

export default function Me() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [displayName, setDisplayName] = useState('');
  const [bio, setBio] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadProfile = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.profileMe();
      setData(res);
      setDisplayName(res.profile?.displayName || user?.username || '');
      setBio(res.profile?.bio || '');
      setAvatarUrl(res.profile?.avatarUrl || '');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProfile();
  }, [user]);

  const save = async (event) => {
    event.preventDefault();
    setSaving(true);
    setMsg('');
    setError('');
    try {
      const profile = await api.updateProfile({ displayName, bio, avatarUrl });
      setData((prev) => ({ ...prev, profile }));
      setMsg('Profile updated successfully');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const name = displayName || user?.username || 'Your profile';

  return (
    <main className="profile-page">
      {loading ? (
        <div className="profile-loading">Loading your profile…</div>
      ) : (
        <>
          <header className="profile-hero">
            <div className="profile-hero-glow" />
            <div className="profile-avatar-wrap">
              {avatarUrl ? (
                <img src={avatarUrl} alt={name} className="profile-avatar" />
              ) : (
                <div className="profile-avatar profile-avatar-fallback">{initials(name)}</div>
              )}
              <span className="profile-status-dot" title="Profile active" />
            </div>

            <div className="profile-identity">
              <span className="profile-eyebrow">YOUR PROFILE</span>
              <h1>{name}</h1>
              <p>@{user?.username || 'listener'}</p>
              {bio && <div className="profile-bio">{bio}</div>}
            </div>

            <div className="profile-hero-actions">
              <Link to="/followers" className="profile-follow-stat">
                <strong>{data?.connections?.followers ?? 0}</strong>
                <span>Followers</span>
              </Link>
              <Link to="/following" className="profile-follow-stat">
                <strong>{data?.connections?.following ?? 0}</strong>
                <span>Following</span>
              </Link>
            </div>
          </header>

          {error && (
            <div className="profile-alert profile-alert-error" role="alert">
              <span>{error}</span>
              <button type="button" onClick={loadProfile}>Retry</button>
            </div>
          )}
          {msg && <div className="profile-alert profile-alert-success" role="status">{msg}</div>}

          <div className="profile-stats-grid">
            <div className="profile-stat-card">
              <span className="profile-stat-icon">↗</span>
              <div><strong>{data?.connections?.mutuals ?? 0}</strong><span>Mutuals</span></div>
            </div>
            <div className="profile-stat-card">
              <span className="profile-stat-icon">♥</span>
              <div><strong>{data?.likedCount ?? 0}</strong><span>Liked songs</span></div>
            </div>
            <div className="profile-stat-card">
              <span className="profile-stat-icon">≡</span>
              <div><strong>{data?.playlistCount ?? 0}</strong><span>Playlists</span></div>
            </div>
          </div>

          <section className="profile-editor">
            <div className="profile-editor-heading">
              <div>
                <span>ACCOUNT SETTINGS</span>
                <h2>Edit profile</h2>
              </div>
              <span className="profile-editor-id">ID · {String(user?.id || '').slice(0, 12)}</span>
            </div>

            <form className="profile-form" onSubmit={save}>
              <div className="profile-field">
                <label htmlFor="profile-name">Display name</label>
                <input
                  id="profile-name"
                  value={displayName}
                  onChange={(event) => setDisplayName(event.target.value)}
                  placeholder="Your display name"
                  maxLength={50}
                />
              </div>

              <div className="profile-field">
                <label htmlFor="profile-avatar">Avatar URL</label>
                <input
                  id="profile-avatar"
                  type="url"
                  value={avatarUrl}
                  onChange={(event) => setAvatarUrl(event.target.value)}
                  placeholder="https://example.com/avatar.jpg"
                />
              </div>

              <div className="profile-field profile-field-full">
                <div className="profile-label-row">
                  <label htmlFor="profile-bio">Bio</label>
                  <span>{bio.length}/300</span>
                </div>
                <textarea
                  id="profile-bio"
                  rows={5}
                  maxLength={300}
                  value={bio}
                  onChange={(event) => setBio(event.target.value)}
                  placeholder="Tell other listeners about yourself"
                />
              </div>

              <div className="profile-form-actions">
                <button type="submit" className="profile-save-button" disabled={saving}>
                  {saving ? 'Saving…' : 'Save profile'}
                </button>
              </div>
            </form>
          </section>
        </>
      )}
    </main>
  );
}