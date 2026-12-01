import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

export default function Login() {
  const { login } = useAuth();
  const nav = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await login(email, password);
      nav(location.state?.from?.pathname || '/', { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="auth-shell">
      <section className="auth-showcase" aria-label="TuneFlow music experience">
        <div className="auth-showcase-glow" />
        <Link className="auth-brand" to="/login" aria-label="TuneFlow home">
          <span className="auth-brand-mark">♪</span>
          <span>TuneFlow</span>
        </Link>

        <div className="auth-showcase-copy">
          <div className="auth-eyebrow">YOUR MUSIC WORLD</div>
          <h2>Every song.<br />Every moment.</h2>
          <p>Stream what you love, discover new favorites, and see what your friends are listening to.</p>
        </div>

        <div className="auth-wave" aria-hidden="true">
          {[18, 30, 48, 64, 38, 52, 82, 58, 36, 68, 46, 28, 56, 72, 42, 24].map((height, index) => (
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
            <p>WELCOME BACK</p>
            <h1>Sign in to TuneFlow</h1>
            <span>Enter your details to continue listening.</span>
          </div>

          {error && <div className="auth-error" role="alert">{error}</div>}

          <div className="auth-field">
            <label htmlFor="login-email">Email address</label>
            <input
              id="login-email"
              type="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              required
            />
          </div>

          <div className="auth-field">
            <label htmlFor="login-password">Password</label>
            <div className="password-wrapper">
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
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
          </div>

          <button className="auth-submit" disabled={busy}>
            {busy ? <span className="auth-spinner" /> : null}
            {busy ? 'Signing in…' : 'Sign in'}
            {!busy && <span aria-hidden="true">→</span>}
          </button>

          <p className="auth-switch">
            New to TuneFlow? <Link to="/signup">Create an account</Link>
          </p>
        </form>
      </section>
    </main>
  );
}
