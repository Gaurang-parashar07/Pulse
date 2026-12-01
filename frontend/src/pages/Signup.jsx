import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

export default function Signup() {
  const { signup } = useAuth();
  const nav = useNavigate();
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const passwordScore = password.length >= 12 ? 3 : password.length >= 8 ? 2 : password.length >= 6 ? 1 : 0;
  const passwordLabel = passwordScore === 3 ? 'Strong' : passwordScore === 2 ? 'Good' : passwordScore === 1 ? 'Fair' : 'Too short';

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await signup(username, email, password);
      nav('/', { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="auth-shell">
      <section className="auth-showcase" aria-label="TuneFlow music community">
        <div className="auth-showcase-glow" />
        <Link className="auth-brand" to="/login" aria-label="TuneFlow home">
          <span className="auth-brand-mark">♪</span>
          <span>TuneFlow</span>
        </Link>

        <div className="auth-showcase-copy">
          <div className="auth-eyebrow">JOIN THE COMMUNITY</div>
          <h2>Find your sound.<br />Share your vibe.</h2>
          <p>Create playlists, upload tracks, follow friends, and build your own listening story.</p>
        </div>

        <div className="auth-wave" aria-hidden="true">
          {[28, 42, 74, 54, 88, 62, 36, 68, 48, 78, 58, 32, 52, 70, 40, 24].map((height, index) => (
            <span key={index} style={{ height }} />
          ))}
        </div>
      </section>

      <section className="auth-panel">
        <form className="auth-card" onSubmit={submit}>
          <Link className="auth-mobile-brand" to="/login">
            <span className="auth-brand-mark">♪</span>
            <span>TuneFlow</span>
          </Link>

          <div className="auth-heading">
            <p>CREATE ACCOUNT</p>
            <h1>Join TuneFlow</h1>
            <span>Your next favorite song is waiting.</span>
          </div>

          {error && <div className="auth-error" role="alert">{error}</div>}

          <div className="auth-field">
            <label htmlFor="signup-username">Username</label>
            <input
              id="signup-username"
              type="text"
              placeholder="Choose a username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              minLength={3}
              autoComplete="username"
              required
            />
          </div>

          <div className="auth-field">
            <label htmlFor="signup-email">Email address</label>
            <input
              id="signup-email"
              type="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              required
            />
          </div>

          <div className="auth-field">
            <label htmlFor="signup-password">Password</label>
            <div className="password-wrapper">
              <input
                id="signup-password"
                type={showPassword ? 'text' : 'password'}
                placeholder="At least 6 characters"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={6}
                autoComplete="new-password"
                required
              />
              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </div>
            {password && (
              <div className={`password-strength score-${passwordScore}`} aria-live="polite">
                <div className="password-strength-bars" aria-hidden="true">
                  <span /><span /><span />
                </div>
                <span>{passwordLabel}</span>
              </div>
            )}
          </div>

          <button className="auth-submit" disabled={busy}>
            {busy ? <span className="auth-spinner" /> : null}
            {busy ? 'Creating account…' : 'Create account'}
            {!busy && <span aria-hidden="true">→</span>}
          </button>

          <p className="auth-switch">
            Already listening? <Link to="/login">Sign in</Link>
          </p>
        </form>
      </section>
    </main>
  );
}
