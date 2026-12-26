import React from 'react';
import { useAuth } from '../context/AuthContext';

export function Navbar({ isLive, onNavigate }) {
  const { user, isAuthenticated, logout } = useAuth();

  function handleLogout() {
    logout();
    onNavigate('/login');
  }

  return (
    <header className="navbar">
      <div className="navbar__inner">
        <button
          type="button"
          className="navbar__brand navbar__brand-btn"
          onClick={() => onNavigate('/')}
        >
          <span className="navbar__logo-mark" aria-hidden="true">
            KL
          </span>
          <div>
            <span className="navbar__title">KRIKBUZZ LIVE</span>
            <span className="navbar__subtitle">Real-Time Cricket Match Centre</span>
          </div>
        </button>

        <div className="navbar__actions">
          <div className={`status-pill ${isLive ? 'status-pill--ok' : 'status-pill--warn'}`}>
            <span className="status-pill__dot" />
            <span>{isLive ? 'System Online' : 'Connecting'}</span>
          </div>

          {isAuthenticated && user ? (
            <div className="user-bar">
              <div className="user-bar__info">
                <span className="user-bar__name">{user.name}</span>
                <span
                  className={`role-badge ${
                    user.role === 'ADMIN' ? 'role-badge--admin' : 'role-badge--fan'
                  }`}
                >
                  {user.role}
                </span>
              </div>
              <button type="button" className="btn btn--ghost" onClick={handleLogout}>
                Logout
              </button>
            </div>
          ) : (
            <div className="auth-nav">
              <button type="button" className="btn btn--ghost" onClick={() => onNavigate('/login')}>
                Log In
              </button>
              <button
                type="button"
                className="btn btn--primary btn--sm"
                onClick={() => onNavigate('/signup')}
              >
                Sign Up
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
