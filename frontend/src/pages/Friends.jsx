import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client.js';

export default function Friends() {
  const [activity, setActivity] = useState([]);
  const [tracksById, setTracksById] = useState({});
  const [profiles, setProfiles] = useState({});
  const [followId, setFollowId] = useState('');
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');

  const load = async () => {
    try {
      const rows = await api.activityMutuals();
      setActivity(rows);
      const ids = [...new Set(rows.flatMap((r) => [r.nowPlaying?.trackId, r.lastPlayed?.trackId].filter(Boolean)))];
      if (ids.length) {
        const tracks = await api.tracks({ ids: ids.join(',') });
        setTracksById(Object.fromEntries(tracks.map((t) => [t._id, t])));
      }
      const people = {};
      await Promise.all(
        rows.map(async (r) => {
          try {
            people[r.userId] = await api.profile(r.userId);
          } catch {
            people[r.userId] = { profile: { userId: r.userId } };
          }
        })
      );
      setProfiles(people);
    } catch (err) {
      setError(err.message);
    }
  };

  useEffect(() => {
    load();
    const t = setInterval(load, 15000);
    return () => clearInterval(t);
  }, []);

  const empty = useMemo(() => !activity.length, [activity]);

  return (
    <div>
      <h1>Friends</h1>
      <p className="sub">Follow someone, wait until they follow you back, then see what they are playing.</p>
      {error && <div className="error">{error}</div>}
      <form
        className="row card"
        style={{ marginBottom: 20 }}
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            await api.follow(followId.trim());
            setMsg('Followed. They become a mutual after they follow you back.');
            setFollowId('');
          } catch (err) {
            setError(err.message);
          }
        }}
      >
        <input
          className="grow"
          placeholder="Paste a user id to follow"
          value={followId}
          onChange={(e) => setFollowId(e.target.value)}
          required
        />
        <button className="btn">Follow</button>
      </form>
      {msg && <div className="success" style={{ marginBottom: 12 }}>{msg}</div>}
      {empty && <p className="sub">No mutuals yet. Open a track uploader’s profile and follow them.</p>}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {activity.map((row) => {
          const now = row.nowPlaying && tracksById[row.nowPlaying.trackId];
          const last = row.lastPlayed && tracksById[row.lastPlayed.trackId];
          const name = profiles[row.userId]?.profile?.displayName || row.userId;
          return (
            <div className="person" key={row.userId}>
              <div>
                <Link className="title" to={`/users/${row.userId}`}>{name}</Link>
                <div className="meta">
                  {now
                    ? `Now playing ${now.title} — ${now.artist}`
                    : last
                      ? `Last played ${last.title} — ${last.artist}`
                      : 'Quiet right now'}
                </div>
              </div>
              <Link className="btn ghost" to={`/users/${row.userId}`}>Profile</Link>
            </div>
          );
        })}
      </div>
    </div>
  );
}
