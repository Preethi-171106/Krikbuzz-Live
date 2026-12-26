import { useState } from 'react';
import { useAuth } from '../context/AuthContext';

export function SignupPage({ onNavigate }) {
  const { signup } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');

    if (password.length < 8) {
      setError('Password must be at least 8 characters long');
      return;
    }

    setSubmitting(true);
    try {
      await signup({ name, email, password });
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
        <span className="hero-panel__eyebrow">Join the Match Centre</span>
        <h1 className="auth-card__title">Create Fan Account</h1>
        <p className="auth-card__subtitle">Sign up to track matches and compete on the leaderboard.</p>

        {error && (
          <div className="form-alert" role="alert">
            {error}
          </div>
        )}

        <form className="auth-form" onSubmit={handleSubmit}>
          <label className="form-field">
            <span className="form-field__label">Full Name</span>
            <input
              type="text"
              className="form-input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Test Fan"
              required
              autoComplete="name"
            />
          </label>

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
            <span className="form-field__label">Password (min 8 characters)</span>
            <input
              type="password"
              className="form-input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 8 characters"
              required
              minLength={8}
              autoComplete="new-password"
            />
          </label>

          <button type="submit" className="btn btn--primary" disabled={submitting}>
            {submitting ? 'Creating account...' : 'Sign Up'}
          </button>
        </form>

        <p className="auth-card__footer">
          Already have an account?{' '}
          <button type="button" className="link-btn" onClick={() => onNavigate('/login')}>
            Log In
          </button>
        </p>
      </div>
    </section>
  );
}
