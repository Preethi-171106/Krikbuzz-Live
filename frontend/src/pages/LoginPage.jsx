import { useState } from 'react';
import { useAuth } from '../context/AuthContext';

export function LoginPage({ onNavigate }) {
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      await login({ email, password });
      onNavigate('/');
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="auth-wrapper">
      <div className="auth-card">
        <span className="hero-panel__eyebrow">Welcome Back</span>
        <h1 className="auth-card__title">Sign in to Krikbuzz Live</h1>
        <p className="auth-card__subtitle">Access live match centre, predictions, and fan chat.</p>

        {error && (
          <div className="form-alert" role="alert">
            {error}
          </div>
        )}

        <form className="auth-form" onSubmit={handleSubmit}>
          <label className="form-field">
            <span className="form-field__label">Email</span>
            <input
              type="email"
              className="form-input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="fan@example.com"
              required
              autoComplete="email"
            />
          </label>

          <label className="form-field">
            <span className="form-field__label">Password</span>
            <input
              type="password"
              className="form-input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              required
              autoComplete="current-password"
            />
          </label>

          <button type="submit" className="btn btn--primary" disabled={submitting}>
            {submitting ? 'Signing in...' : 'Log In'}
          </button>
        </form>

        <p className="auth-card__footer">
          New to Krikbuzz Live?{' '}
          <button type="button" className="link-btn" onClick={() => onNavigate('/signup')}>
            Create a Fan Account
          </button>
        </p>
      </div>
    </section>
  );
}
