import { useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { Eye, EyeOff, Sun, Moon } from 'lucide-react';
import { useAuth } from '../hooks/useAppContexts';

export default function Login({ theme, setTheme }) {
  const { user, login } = useAuth();
  const location = useLocation();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);

  const redirectTo = location.state?.from || '/';

  if (user) return <Navigate to={redirectTo} replace />;

  async function handleSubmit(e) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await login(username, password);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not reach the server. If it was idle, wait a few seconds and try again.');
      setLoading(false);
    }
  }

  return (
    <div className="login-shell">
      <div style={{ position: 'fixed', top: 16, right: 16 }}>
        <button
          type="button"
          className="icon-btn icon-btn-bordered"
          onClick={() => setTheme?.(theme === 'dark' ? 'light' : 'dark')}
          title="Toggle color theme"
          aria-label="Toggle color theme"
        >
          {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
        </button>
      </div>

      <div className="login-card">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20 }}>
          <span className="brand-mark">S</span>
          <div>
            <h2 style={{ margin: 0, fontSize: 18, fontWeight: 600 }}>SEO Command Center</h2>
            <p className="subtitle" style={{ margin: 0 }}>Sign in with your team credentials</p>
          </div>
        </div>

        <form className="panel" onSubmit={handleSubmit}>
          {error && <div className="alert alert-error">{error}</div>}

          <div className="form-group">
            <label>Username</label>
            <input
              required
              autoFocus
              autoComplete="username"
              value={username}
              onChange={e => setUsername(e.target.value)}
              placeholder="Enter username"
            />
          </div>

          <div className="form-group">
            <label>Password</label>
            <div className="input-with-toggle">
              <input
                required
                type={show ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="Enter password"
              />
              <button
                type="button"
                className="input-toggle"
                onClick={() => setShow(s => !s)}
                title={show ? 'Hide password' : 'Show password'}
              >
                {show ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          <button className="btn" disabled={loading} style={{ width: '100%' }}>
            {loading ? <><span className="spinner" /> Signing in…</> : 'Sign in'}
          </button>
        </form>
      </div>
    </div>
  );
}
