import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import TrackList from '../components/TrackList.jsx';
import { initials } from '../lib/format.js';

export default function UserProfile() {
  const { userId } = useParams();
  const { user } = useAuth();
  const [profile, setProfile] = useState(null);
  const [tracks, setTracks] = useState([]);
  const [following, setFollowing] = useState(false);
  const [followBusy, setFollowBusy] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const [profileRes, tracksRes, mutualsRes] = await Promise.all([
        api.profile(userId),
        api.tracks({ uploader: userId }),
        api.mutuals().catch(() => ({ mutuals: [] })),
      ]);
      setProfile(profileRes);
      setTracks(tracksRes);
      setFollowing((mutualsRes.mutuals || []).includes(userId));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [userId]);

  const toggleFollow = async () => {
    setFollowBusy(true);
    setError('');
    try {
      if (following) await api.unfollow(userId);
      else await api.follow(userId);
      setFollowing((current) => !current);
      setProfile(await api.profile(userId));
    } catch (err) {
      setError(err.message);
    } finally {
      setFollowBusy(false);
    }
  };

  const name = profile?.profile?.displayName || 'Listener';
  const avatarUrl = profile?.profile?.avatarUrl;
  const bio = profile?.profile?.bio || 'No bio yet.';

  return (
    <main className="profile-page public-profile-page">
      {loading ? (
        <div className="profile-loading">Loading profile…</div>
      ) : error && !profile ? (
        <div className="profile-alert profile-alert-error">
          <span>{error}</span>
          <button type="button" onClick={load}>Retry</button>
        </div>
      ) : profile && (
        <>
          {error && <div className="profile-alert profile-alert-error" role="alert">{error}</div>}

          <header className="profile-hero">
            <div className="profile-hero-glow" />
            <div className="profile-avatar-wrap">
              {avatarUrl ? (
                <img src={avatarUrl} alt={name} className="profile-avatar" />
              ) : (
                <div className="profile-avatar profile-avatar-fallback">{initials(name)}</div>
              )}
            </div>

            <div className="profile-identity">
              <span className="profile-eyebrow">LISTENER PROFILE</span>
              <h1>{name}</h1>
              <div className="profile-bio">{bio}</div>
            </div>

            {user?.id !== userId && (
              <button
                type="button"
                className={`profile-follow-button ${following ? 'following' : ''}`}
                onClick={toggleFollow}
                disabled={followBusy}
              >
                {followBusy ? 'Please wait…' : following ? 'Following' : 'Follow'}
              </button>
            )}
          </header>

          <div className="profile-stats-grid public-profile-stats">
            <div className="profile-stat-card">
              <span className="profile-stat-icon">↗</span>
              <div><strong>{profile.connections?.followers ?? 0}</strong><span>Followers</span></div>
            </div>
            <div className="profile-stat-card">
              <span className="profile-stat-icon">◉</span>
              <div><strong>{profile.connections?.following ?? 0}</strong><span>Following</span></div>
            </div>
            <div className="profile-stat-card">
              <span className="profile-stat-icon">≡</span>
              <div><strong>{tracks.length}</strong><span>Uploaded tracks</span></div>
            </div>
          </div>

          <section className="profile-tracks-section">
            <div className="profile-editor-heading">
              <div>
                <span>DISCOGRAPHY</span>
                <h2>Uploaded tracks</h2>
              </div>
              <span className="profile-editor-id">{tracks.length} {tracks.length === 1 ? 'TRACK' : 'TRACKS'}</span>
            </div>
            <TrackList tracks={tracks} />
          </section>
        </>
      )}
    </main>
  );
}
