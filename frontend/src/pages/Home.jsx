/* src/pages/Home.jsx */
import { useEffect, useState, useMemo, useCallback } from 'react';
import { Link, useNavigate, useOutletContext } from 'react-router-dom';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { usePlayer } from '../context/PlayerContext.jsx';
import { coverStyle, initials } from '../lib/format.js';
import SearchAutocomplete from '../components/SearchAutocomplete.jsx';
import NowPlayingSidebar from '../components/NowPlayingSidebar.jsx';

export default function Home() {
  const { user } = useAuth();
  const { playTrack, current, playing, toggleLike, liked, statsTick } = usePlayer();
  const navigate = useNavigate();
  const outletCtx = useOutletContext() || {};
  const toggleMobileDrawer = outletCtx.toggleMobileDrawer;
  const setLayoutTracks = outletCtx.setLayoutTracks;

  const [q, setQ] = useState('');
  const [tracks, setTracks] = useState([]);
  const [profileData, setProfileData] = useState(null);
  const [playlists, setPlaylists] = useState([]);
  const [friendActivity, setFriendActivity] = useState([]);
  const [friendProfiles, setFriendProfiles] = useState({});
  const [tracksById, setTracksById] = useState({});
  const [selectedMonth, setSelectedMonth] = useState('This Month');
  const [listeningStats, setListeningStats] = useState({ totalMinutes: 0, totalHours: 0, percentChange: 0 });
  const [activeGenre, setActiveGenre] = useState('All');
  const [error, setError] = useState('');

  // Debounced search query handler
  const [debouncedQ, setDebouncedQ] = useState('');
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedQ(q);
    }, 300);
    return () => clearTimeout(handler);
  }, [q]);

  // Suggested users list
  

  // Load all initial data
  const loadData = useCallback(async () => {
    try {
      const [tracksRes, profileRes, playlistsRes] = await Promise.all([
        api.tracks({ q: debouncedQ.trim(), limit: 80 }),
        api.profileMe().catch(() => null),
        api.playlists().catch(() => []),
      ]);

      setTracks(tracksRes || []);
      setProfileData(profileRes);
      setPlaylists(playlistsRes || []);
      // Share tracks with Layout so MobileNowPlaying can use them
      if (setLayoutTracks) setLayoutTracks(tracksRes || []);

      try {
        const rows = await api.activityMutuals();
        setFriendActivity(rows || []);
        const ids = [...new Set((rows || []).flatMap((r) => [r.nowPlaying?.trackId, r.lastPlayed?.trackId].filter(Boolean)))];
        if (ids.length) {
          const fetchedTracks = await api.tracks({ ids: ids.join(',') });
          setTracksById(Object.fromEntries((fetchedTracks || []).map((t) => [t._id, t])));
        }
        const people = {};
        await Promise.all(
          (rows || []).map(async (r) => {
            try {
              people[r.userId] = await api.profile(r.userId);
            } catch {
              people[r.userId] = { profile: { displayName: r.userId } };
            }
          })
        );
        setFriendProfiles(people);
      } catch {
        // Social service optional
      }
    } catch (err) {
      setError(err.message);
    }
  }, [debouncedQ]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Refresh listening stats when dropdown changes, user logs in, or heartbeat ticks
  useEffect(() => {
    const periodKey =
      selectedMonth === 'Last Month'
        ? 'last_month'
        : selectedMonth === 'All Time'
        ? 'all_time'
        : 'this_month';

    api.getListeningStats(periodKey)
      .then((res) => {
        if (res && typeof res.totalMinutes === 'number') {
          setListeningStats(res);
        }
      })
      .catch(() => {});
  }, [selectedMonth, user, statsTick]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    api.tracks({ q: q.trim(), limit: 80 })
      .then(setTracks)
      .catch((err) => setError(err.message));
  };

  // Top artists aggregated from the real tracks returned by the API
  const topArtists = useMemo(() => {
    const counts = {};
    tracks.forEach((t) => {
      const artist = t.artist || 'Unknown';
      counts[artist] = (counts[artist] || 0) + 1;
    });

    return Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([artist, count]) => ({ artist, count }));
  }, [tracks]);

  // Unique genres for filter tabs
  const genres = useMemo(() => {
    const set = new Set();
    tracks.forEach((t) => {
      if (t.genre) set.add(t.genre);
    });
    return ['All', ...Array.from(set)];
  }, [tracks]);

  const filteredTracks = useMemo(() => {
    if (activeGenre === 'All') return tracks;
    return tracks.filter((t) => (t.genre || '').toLowerCase() === activeGenre.toLowerCase());
  }, [tracks, activeGenre]);

  const displayName = profileData?.profile?.displayName || user?.username || 'Listener';
  const bio = profileData?.profile?.bio || 'Your music, your vibe.';
  const avatarUrl = profileData?.profile?.avatarUrl;
  const followersCount = profileData?.connections?.followers ?? 0;
  const followingCount = profileData?.connections?.following ?? 0;
  const playlistCount = playlists.length || profileData?.playlistCount || 0;

  return (
    <div className="tuneflow-home">
      {/* ── TOP NAV BAR (Responsive: Mobile / Tablet / Desktop) ── */}
      <header className="tf-topbar">
        {/* Mobile Hamburger Drawer Button */}
        {toggleMobileDrawer && (
          <button
            type="button"
            className="tf-mobile-menu-btn"
            onClick={toggleMobileDrawer}
            aria-label="Open navigation drawer"
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="3" y1="12" x2="21" y2="12" />
              <line x1="3" y1="6" x2="21" y2="6" />
              <line x1="3" y1="18" x2="21" y2="18" />
            </svg>
          </button>
        )}

        {/* Desktop History Navigation */}
        <div className="tf-nav-arrows">
          <button
            type="button"
            className="tf-arrow-btn"
            onClick={() => window.history.back()}
            title="Go back"
            aria-label="Back"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M15 18l-6-6 6-6"/></svg>
          </button>
          <button
            type="button"
            className="tf-arrow-btn"
            onClick={() => window.history.forward()}
            title="Go forward"
            aria-label="Forward"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M9 18l6-6-6-6"/></svg>
          </button>
        </div>

        {/* Global Greeting on Top (as in Reference) */}
        <div className="tf-topbar-greeting">
          <h1 className="tf-greeting-title">Hi, {displayName} </h1>
          <p className="tf-greeting-sub">Your music, your vibe.</p>
        </div>

        {/* Search Bar with Autocomplete & Discover (Spotify-style) */}
        <SearchAutocomplete
          onSelectArtist={(artistName) => {
            api.tracks({ q: artistName, limit: 80 })
              .then(setTracks)
              .catch(() => {});
          }}
          onSelectSong={(song) => {
            // Instant playback is handled by usePlayer inside SearchAutocomplete
          }}
        />

        {/* Right Topbar Actions */}
        <div className="tf-topbar-actions">
          <button type="button" className="tf-icon-button" title="Notifications" aria-label="Notifications">
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>
          </button>
          <Link to="/me" className="tf-user-avatar-badge" title="Go to profile" aria-label="Profile">
            {avatarUrl ? (
              <img src={avatarUrl} alt={displayName} className="tf-avatar-img" loading="lazy" />
            ) : (
              <div className="tf-avatar-placeholder">{initials(displayName)}</div>
            )}
          </Link>
        </div>
      </header>

      {error && <div className="error" style={{ marginBottom: 16 }}>{error}</div>}

      {/* ── 2-COLUMN MAIN CONTENT (Responsive Dashboard) ── */}
      <div className="tf-dashboard-grid">
        {/* LEFT COLUMN: HERO USER CARD, LISTENING STATS, TOP ARTISTS, PLAYLISTS, FEATURED */}
        <div className="tf-main-col">
          {/* 1. HERO USER PROFILE BANNER */}
          <section className="tf-hero-card" aria-label="User Profile Summary">
            <div className="tf-hero-avatar-wrap">
              {avatarUrl ? (
                <img src={avatarUrl} alt={displayName} className="tf-hero-avatar" loading="lazy" />
              ) : (
                <div className="tf-hero-avatar-fallback">{initials(displayName)}</div>
              )}
            </div>

            <div className="tf-hero-info">
              <div className="tf-hero-title-row">
                <h2>{displayName}</h2>
                <svg className="tf-verified-badge" width="18" height="18" viewBox="0 0 24 24" fill="#a78bfa" title="Verified listener">
                  <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z"/>
                </svg>
              </div>
              <p className="tf-hero-meta">
                @{user?.username || 'ryan'} • {bio}
              </p>

              <div className="tf-hero-stats">
                <Link to="/followers" className="tf-stat-item">
                  <span className="tf-stat-num">{followersCount}</span>
                  <span className="tf-stat-label">Followers</span>
                </Link>
                <Link to="/following" className="tf-stat-item">
                  <span className="tf-stat-num">{followingCount}</span>
                  <span className="tf-stat-label">Following</span>
                </Link>
                <Link to="/playlists" className="tf-stat-item">
                  <span className="tf-stat-num">{playlistCount}</span>
                  <span className="tf-stat-label">Playlists</span>
                </Link>
              </div>
            </div>

            <button
              type="button"
              className="tf-edit-profile-btn"
              onClick={() => navigate('/me')}
              aria-label="Edit Profile"
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
              Edit Profile
            </button>
          </section>

          {/* 2. STATS & TOP ARTISTS ROW */}
          <div className="tf-middle-row">
            {/* Listening Stats Card */}
            <div className="tf-card tf-stats-card" aria-label="Listening Statistics">
              <div className="tf-card-header">
                <div className="tf-card-title">
                  <span className="tf-card-icon" style={{ color: '#a78bfa' }}></span>
                  <span>Your Listening Stats</span>
                </div>
                <select
                  className="tf-dropdown"
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(e.target.value)}
                  aria-label="Filter listening stats by period"
                >
                  <option>This Month</option>
                  <option>Last Month</option>
                  <option>All Time</option>
                </select>
              </div>

              <div className="tf-stats-body">
                <div className="tf-stats-big-num">
                  {typeof listeningStats?.totalMinutes === 'number'
                    ? `${listeningStats.totalMinutes.toLocaleString()} min`
                    : '0 min'}
                  {Number(listeningStats?.totalHours) > 0 ? (
                    <span className="tf-stats-hrs">
                      ({listeningStats.totalHours} hrs)
                    </span>
                  ) : null}
                </div>
                <div className="tf-stats-sub">Total Listening Time</div>
                <div className="tf-stats-badge">
                  <span>
                    {typeof listeningStats?.percentChange === 'number'
                      ? listeningStats.percentChange >= 0
                        ? `↑ ${listeningStats.percentChange}% from last month`
                        : `↓ ${Math.abs(listeningStats.percentChange)}% from last month`
                      : '↑ 0% from last month'}
                  </span>
                </div>
              </div>

              {/* Responsive Wave SVG Graph */}
              <div className="tf-wave-container">
                <svg className="tf-wave-svg" viewBox="0 0 500 120" preserveAspectRatio="none">
                  <defs>
                    <linearGradient id="waveGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#8b5cf6" stopOpacity="0.45" />
                      <stop offset="100%" stopColor="#8b5cf6" stopOpacity="0.0" />
                    </linearGradient>
                  </defs>
                  <path
                    d="M 0,90 Q 70,20 150,70 T 300,50 T 420,30 T 500,80 L 500,120 L 0,120 Z"
                    fill="url(#waveGrad)"
                  />
                  <path
                    d="M 0,90 Q 70,20 150,70 T 300,50 T 420,30 T 500,80"
                    fill="none"
                    stroke="#a78bfa"
                    strokeWidth="3.5"
                  />
                </svg>
              </div>
            </div>

            {/* Top 5 Artists Card */}
            <div className="tf-card tf-artists-card" aria-label="Top 5 Artists">
              <div className="tf-card-header">
                <div className="tf-card-title">
                  <span className="tf-card-icon" style={{ color: '#fbbf24' }}></span>
                  <div>
                    <div>Top 5 Artists</div>
                    <span className="tf-sub-sm">Most listened this month</span>
                  </div>
                </div>
              </div>

              <div className="tf-artists-list">
                {topArtists.length ? topArtists.map((item, idx) => (
                  <div key={item.artist} className="tf-artist-row">
                    <span className="tf-rank">{idx + 1}</span>
                    <div className="tf-artist-avatar">{initials(item.artist)}</div>
                    <div className="tf-artist-name grow">{item.artist}</div>
                    <span className="tf-artist-mins">{item.count} {item.count === 1 ? 'track' : 'tracks'}</span>
                  </div>
                )) : (
                  <p className="sub" style={{ margin: 0 }}>No artist activity yet.</p>
                )}
              </div>
            </div>
          </div>

          {/* 3. YOUR PLAYLISTS SECTION */}
          <section className="tf-card tf-playlists-section" aria-label="Your Playlists">
            <div className="tf-card-header" style={{ marginBottom: 16 }}>
              <div className="tf-card-title">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#a78bfa" strokeWidth="2"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>
                <span>Your Playlists</span>
              </div>
              <div className="tf-playlist-actions">
                <Link to="/playlists" className="tf-link-action">
                  View All →
                </Link>
                <Link to="/playlists" className="tf-create-pl-btn">
                  + Create Playlist
                </Link>
              </div>
            </div>

            <div className="tf-playlists-scroll">
              {playlists.length ? playlists.map((pl) => (
                <Link to={`/playlists/${pl._id}`} key={pl._id} className="tf-playlist-card">
                  <div className="tf-playlist-cover-wrap">
                    {pl.cover ? (
                      <img src={pl.cover} alt={pl.name} className="tf-playlist-img" loading="lazy" />
                    ) : (
                      <div className="tf-playlist-cover-fallback" style={coverStyle(pl.name)}>
                        {initials(pl.name)}
                      </div>
                    )}
                    <button
                      type="button"
                      className="tf-playlist-play-icon"
                      title="Play playlist"
                      onClick={(e) => {
                        e.preventDefault();
                        navigate(`/playlists/${pl._id}`);
                      }}
                    >
                      ▶
                    </button>
                  </div>
                  <div className="tf-playlist-info">
                    <div className="tf-playlist-name">{pl.name}</div>
                    <div className="tf-playlist-count">{(pl.tracks || []).length} songs</div>
                  </div>
                </Link>
              )) : (
                <p className="sub" style={{ margin: 0 }}>Create a playlist to see it here.</p>
              )}
            </div>
          </section>

          {/* 4. TRACKS SECTION WITH GENRE TABS */}
          <section className="tf-card tf-tracks-section" aria-label="Featured Songs">
            <div className="tf-card-header" style={{ marginBottom: 16 }}>
              <div className="tf-card-title">
                <span className="tf-card-icon">🎵</span>
                <span>Featured Songs</span>
              </div>
              {/* Genre Filter Pills */}
              <div className="tf-genre-pills">
                {genres.map((g) => (
                  <button
                    type="button"
                    key={g}
                    className={`tf-genre-pill ${activeGenre === g ? 'active' : ''}`}
                    onClick={() => setActiveGenre(g)}
                  >
                    {g}
                  </button>
                ))}
              </div>
            </div>

            <div className="tf-song-list">
              {filteredTracks.slice(0, 15).map((track) => {
                const active = current && String(current._id) === String(track._id);
                const isLiked = liked.has(String(track._id));
                return (
                  <div key={track._id} className={`tf-song-row ${active ? 'active' : ''}`}>
                    <div
                      className="tf-song-left"
                      onClick={() => playTrack(track, filteredTracks)}
                      role="button"
                      tabIndex={0}
                      aria-label={`Play ${track.title}`}
                    >
                      {track.coverUrl ? (
                        <img src={track.coverUrl} alt={track.title} className="tf-song-thumb" loading="lazy" />
                      ) : (
                        <div className="tf-song-thumb-fallback" style={coverStyle(track.title)}>
                          {initials(track.title)}
                        </div>
                      )}
                      <div className="tf-play-overlay">
                        {active && playing ? '❚❚' : '▶'}
                      </div>
                    </div>

                    <div
                      className="tf-song-meta grow"
                      onClick={() => playTrack(track, filteredTracks)}
                      role="button"
                      tabIndex={0}
                    >
                      <div className="tf-song-title">{track.title}</div>
                      <div className="tf-song-sub">
                        <span>{track.artist}</span>
                        {track.album ? <span>• {track.album}</span> : null}
                        {track.genre ? <span className="tf-genre-badge">{track.genre}</span> : null}
                      </div>
                    </div>

                    <button
                      type="button"
                      className={`tf-like-btn ${isLiked ? 'liked' : ''}`}
                      onClick={() => toggleLike(track._id)}
                      title={isLiked ? 'Unlike' : 'Like'}
                      aria-label="Like song"
                    >
                      {isLiked ? '♥' : '♡'}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        {/* RIGHT COLUMN: SPOTIFY-STYLE NOW PLAYING & ABOUT THE ARTIST */}
        <NowPlayingSidebar
          defaultTrack={tracks[0] || null}
          tracks={tracks}
          onSelectArtist={(artistName) => {
            api.tracks({ q: artistName, limit: 80 }).then(setTracks).catch(() => {});
          }}
        />
      </div>
    </div>
  );
}
