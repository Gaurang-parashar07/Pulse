import { useEffect, useState } from 'react';
import { api } from '../api/client.js';
import { Link } from 'react-router-dom';

export default function Followers() {
  const [profiles, setProfiles] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    // The current user's ID is available via auth context, but we can fetch it from /api/profile/me
    api.profileMe()
      .then((res) => {
        const ids = res.connections?.followers || [];
        return Promise.all(ids.map((id) => api.profile(id).catch(() => ({ profile: { userId: id } }))));
      })
      .then((people) => setProfiles(people))
      .catch((err) => setError(err.message));
  }, []);

  if (error) return <div className="error">{error}</div>;

  return (
    <div>
      <h1>Followers</h1>
      {profiles.length === 0 ? (
        <p>No followers yet.</p>
      ) : (
        <ul>
          {profiles.map((p) => (
            <li key={p.profile?.userId}>
              <Link to={`/users/${p.profile?.userId}`}> {p.profile?.displayName || p.profile?.userId} </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
