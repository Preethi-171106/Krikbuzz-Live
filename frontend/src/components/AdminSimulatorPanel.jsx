import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { controlSimulator } from '../services/simulatorService';

export function AdminSimulatorPanel({ onMatchReset }) {
  const { token, user } = useAuth();
  const [loadingAction, setLoadingAction] = useState('');
  const [running, setRunning] = useState(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  if (user?.role !== 'ADMIN') {
    return null;
  }

  async function handleAction(action) {
    setError('');
    setMessage('');
    setLoadingAction(action);

    try {
      const result = await controlSimulator({ matchId: 'demo', token, action });
      if (typeof result.running === 'boolean') {
        setRunning(result.running);
      }
      setMessage(result.message || `Action '${action}' completed`);
      if (action === 'reset' && onMatchReset) {
        onMatchReset();
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingAction('');
    }
  }

  return (
    <section className="panel-card admin-panel" aria-label="Admin Simulator Controls">
      <div className="panel-card__header">
        <div>
          <h2 className="panel-card__title">Admin Simulator Controls</h2>
          <p className="panel-card__subtitle">Manage the live demo match engine</p>
        </div>
        {running !== null && (
          <span className={`badge ${running ? 'badge--success' : 'badge--neutral'}`}>
            {running ? 'Running' : 'Stopped'}
          </span>
        )}
      </div>

      {error && (
        <div className="form-alert" role="alert">
          {error}
        </div>
      )}

      {message && <div className="form-success">{message}</div>}

      <div className="admin-actions">
        <button
          type="button"
          className="btn btn--primary"
          onClick={() => handleAction('start')}
          disabled={Boolean(loadingAction)}
        >
          {loadingAction === 'start' ? 'Starting...' : 'Start'}
        </button>

        <button
          type="button"
          className="btn btn--ghost"
          onClick={() => handleAction('stop')}
          disabled={Boolean(loadingAction)}
        >
          {loadingAction === 'stop' ? 'Stopping...' : 'Stop'}
        </button>

        <button
          type="button"
          className="btn btn--ghost"
          onClick={() => handleAction('step')}
          disabled={Boolean(loadingAction)}
        >
          {loadingAction === 'step' ? 'Stepping...' : 'Step (1 Ball)'}
        </button>

        <button
          type="button"
          className="btn btn--danger"
          onClick={() => handleAction('reset')}
          disabled={Boolean(loadingAction)}
        >
          {loadingAction === 'reset' ? 'Resetting...' : 'Reset Match'}
        </button>
      </div>
    </section>
  );
}
