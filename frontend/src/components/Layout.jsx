/* src/components/Layout.jsx */
import { useState, useEffect } from 'react';
import { NavLink, Outlet, useLocation, Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { usePlayer } from '../context/PlayerContext.jsx';
import PlayerBar from './PlayerBar.jsx';
import MobileNowPlaying from './MobileNowPlaying.jsx';
import { initials } from '../lib/format.js';

export default function Layout() {
  const { user, logout } = useAuth();
  const { current } = usePlayer();

  // Mobile Now Playing sheet state
  const [mobileNPOpen, setMobileNPOpen] = useState(false);
  const [layoutTracks, setLayoutTracks] = useState([]);
  const location = useLocation();
  const navigate = useNavigate();

  // Desktop/Tablet collapse state (icon-only mode)
  const [collapsed, setCollapsed] = useState(false);
  // Mobile drawer state
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  const toggleSidebar = () => setCollapsed((c) => !c);
  const toggleMobileDrawer = () => setMobileDrawerOpen((o) => !o);
  const closeMobileDrawer = () => setMobileDrawerOpen(false);

  // Close mobile drawer on route navigation
  useEffect(() => {
    setMobileDrawerOpen(false);
  }, [location.pathname]);

  // Handle Escape key and body scroll lock when mobile drawer is open
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && mobileDrawerOpen) {
        setMobileDrawerOpen(false);
      }
    };
    if (mobileDrawerOpen) {
      document.body.style.overflow = 'hidden';
      window.addEventListener('keydown', handleKeyDown);
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [mobileDrawerOpen]);

  const displayName = user?.username || 'User';

  return (
    <div className="app">
      {/* ── MOBILE OVERLAY BACKDROP ── */}
      {mobileDrawerOpen && (
        <div
          className="tf-drawer-backdrop"
          onClick={closeMobileDrawer}
          aria-hidden="true"
        />
      )}

      {/* ── SIDEBAR (DESKTOP / TABLET / MOBILE DRAWER) ── */}
      <aside
        className={`sidebar ${collapsed ? 'collapsed' : ''} ${
          mobileDrawerOpen ? 'drawer-open' : ''
        }`}
        aria-label="Main Navigation"
      >
        {/* Brand / Logo */}
        <div className="brand">
          <Link to="/" className="brand-link" onClick={closeMobileDrawer}>
            <div className="logo">
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                stroke="#fff"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M9 18V5l12-2v13" />
                <circle cx="6" cy="18" r="3" />
                <circle cx="18" cy="16" r="3" />
              </svg>
            </div>
            <span className="brand-name">TuneFlow</span>
          </Link>

          {/* Close button for mobile drawer */}
          <button
            className="tf-drawer-close-btn"
            onClick={closeMobileDrawer}
            aria-label="Close menu"
          >
            ✕
          </button>
        </div>

        {/* Desktop / Tablet collapse button */}
        <button
          className="toggle-btn"
          onClick={toggleSidebar}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          title={collapsed ? 'Expand' : 'Collapse'}
        >
          {collapsed ? (
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                d="M9 6l6 6-6 6"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          ) : (
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                d="M15 6l-6 6 6 6"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          )}
        </button>

        {/* Navigation links */}
        <nav className="nav mobile-nav">
          <NavLink to="/" end title="Home">
            <svg
              className="nav-icon"
              viewBox="0 0 24 24"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                d="M3 9.5L12 3l9 6.5V21a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1V9.5z"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span className="nav-label">Home</span>
          </NavLink>

          <NavLink to="/liked" title="Liked Songs">
            <svg
              className="nav-icon"
              viewBox="0 0 24 24"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                d="M20.8 4.6a5.5 5.5 0 00-7.8 0L12 5.6l-1-1a5.5 5.5 0 00-7.8 7.8l1 1L12 21l7.8-7.8 1-1a5.5 5.5 0 000-7.8z"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span className="nav-label">Liked</span>
          </NavLink>

          <NavLink to="/playlists" title="Playlists">
            <svg
              className="nav-icon"
              viewBox="0 0 24 24"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <rect x="3" y="6" width="18" height="2" rx="1" fill="currentColor" />
              <rect x="3" y="11" width="12" height="2" rx="1" fill="currentColor" />
              <rect x="3" y="16" width="18" height="2" rx="1" fill="currentColor" />
            </svg>
            <span className="nav-label">Playlists</span>
          </NavLink>

          <NavLink to="/friends" title="Friends & Activity">
            <svg
              className="nav-icon"
              viewBox="0 0 24 24"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <circle cx="9" cy="9" r="4" stroke="currentColor" strokeWidth="2" />
              <path
                d="M17 19a5 5 0 00-10 0"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
            <span className="nav-label">Friends</span>
          </NavLink>

          <NavLink to="/history" title="Listening History">
            <svg
              className="nav-icon"
              viewBox="0 0 24 24"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                d="M12 8v4l3 3"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2" />
            </svg>
            <span className="nav-label">History</span>
          </NavLink>

          <NavLink to="/me" title="Your Profile">
            <svg
              className="nav-icon"
              viewBox="0 0 24 24"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <circle cx="12" cy="8" r="4" stroke="currentColor" strokeWidth="2" />
              <path
                d="M6 20c0-3.3 2.7-6 6-6s6 2.7 6 6"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
            <span className="nav-label">Profile</span>
          </NavLink>
        </nav>

        {/* Quick action: + Create Playlist */}
        <div className="tf-side-create-wrap">
          <Link to="/playlists" className="tf-side-create-btn">
            <span className="tf-plus-icon">+</span>
            <span className="nav-label">Create Playlist</span>
          </Link>
        </div>

        {/* User Profile Mini Footer (as in Reference) */}
        <div className="side-foot">
          <Link to="/me" className="tf-side-user-card" title="View Profile">
            <div className="tf-side-user-avatar">
              {initials(displayName)}
            </div>
            <div className="tf-side-user-text">
              <div className="tf-side-user-name">{displayName}</div>
              <div className="tf-side-user-sub">View Profile</div>
            </div>
          </Link>
          <button
            className="icon-btn tf-signout-btn"
            onClick={logout}
            title="Sign out"
          >
            Sign out
          </button>
        </div>
      </aside>

      {/* ── MAIN CONTENT AREA ── */}
      <main className="main" id="main-content">
        <Outlet context={{ toggleMobileDrawer, setLayoutTracks }} />
      </main>

      {/* ── PERSISTENT BOTTOM PLAYER BAR ── */}
      <PlayerBar onExpandMobile={() => setMobileNPOpen(true)} />

      {/* ── MOBILE FULL-SCREEN NOW PLAYING SHEET ── */}
      <MobileNowPlaying
        open={mobileNPOpen}
        onClose={() => setMobileNPOpen(false)}
        tracks={layoutTracks}
      />

      {/* ── MOBILE FIXED BOTTOM NAVIGATION BAR ── */}
      <nav className="tf-bottom-nav" aria-label="Mobile Navigation">
        <NavLink to="/" end className="tf-bottom-nav-item">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 9.5L12 3l9 6.5V21a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1V9.5z" />
          </svg>
          <span>Home</span>
        </NavLink>

        <button
          type="button"
          className="tf-bottom-nav-item"
          onClick={() => {
            navigate('/');
            window.setTimeout(() => {
              const searchInput = document.querySelector('.tf-search-bar input');
              if (searchInput) searchInput.focus();
            }, 100);
          }}
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="11" cy="11" r="8" />
            <path d="M21 21l-4.35-4.35" />
          </svg>
          <span>Search</span>
        </button>

        <NavLink to="/playlists" className="tf-bottom-nav-item">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M2 17h20M2 12h20M2 7h20" />
          </svg>
          <span>Library</span>
        </NavLink>

        <NavLink to="/liked" className="tf-bottom-nav-item">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M20.8 4.6a5.5 5.5 0 00-7.8 0L12 5.6l-1-1a5.5 5.5 0 00-7.8 7.8l1 1L12 21l7.8-7.8 1-1a5.5 5.5 0 000-7.8z" />
          </svg>
          <span>Liked</span>
        </NavLink>

        <NavLink to="/me" className="tf-bottom-nav-item">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="8" r="4" />
            <path d="M6 20c0-3.3 2.7-6 6-6s6 2.7 6 6" />
          </svg>
          <span>Profile</span>
        </NavLink>
      </nav>
    </div>
  );
}
