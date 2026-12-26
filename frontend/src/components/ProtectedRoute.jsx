import { useEffect } from 'react';
import { useAuth } from '../context/AuthContext';

export function ProtectedRoute({ children, requiredRole, onUnauthenticated }) {
  const { isAuthenticated, isLoading, user } = useAuth();

  useEffect(() => {
    if (!isLoading && !isAuthenticated && onUnauthenticated) {
      onUnauthenticated();
    }
  }, [isLoading, isAuthenticated, onUnauthenticated]);

  if (isLoading) {
    return (
      <section className="auth-card" aria-busy="true">
        <p className="status-card__detail">Verifying your session...</p>
      </section>
    );
  }

  if (!isAuthenticated) {
    return null;
  }

  if (requiredRole && user?.role !== requiredRole) {
    return (
      <section className="auth-card">
        <h1 className="auth-card__title">Access Denied</h1>
        <p className="status-card__detail">
          Your role ({user?.role}) does not have permission to view this page.
        </p>
      </section>
    );
  }

  return children;
}
