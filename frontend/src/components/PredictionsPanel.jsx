import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { fetchMyPredictions, submitMatchPrediction } from '../services/predictionService';

const BUCKETS = ['0-5', '6-10', '11+'];

export function PredictionsPanel({ matchData, balls, latestBall, lastOverCompleted }) {
  const { token, user } = useAuth();
  const [selectedBucket, setSelectedBucket] = useState('6-10');
  const [myPredictions, setMyPredictions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const match = matchData?.match;
  const activeInnings = latestBall?.innings || match?.current_innings || 1;
  const inningsBalls = balls.filter((b) => b.innings === activeInnings);
  const legalBalls = inningsBalls.filter((b) => b.is_legal).length;
  const maxOverStarted = inningsBalls.reduce((max, b) => Math.max(max, b.over_number), -1);

  const upcomingOver =
    inningsBalls.length === 0
      ? 0
      : legalBalls % 6 === 0 && maxOverStarted < legalBalls / 6
      ? legalBalls / 6
      : maxOverStarted + 1;

  const isCurrentOverLocked = maxOverStarted >= 0 && maxOverStarted >= Math.floor(legalBalls / 6);
  const oversLimit = match?.overs_limit || 20;
  const isOverAvailable = match?.status === 'LIVE' && upcomingOver < oversLimit;

  const existingForUpcoming = myPredictions.find(
    (p) => p.innings === activeInnings && p.over_number === upcomingOver
  );

  useEffect(() => {
    if (!token) return;
    let active = true;
    setLoading(true);

    fetchMyPredictions('demo', token)
      .then((preds) => {
        if (active) setMyPredictions(preds);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [token, lastOverCompleted]);

  async function handleSubmit() {
    setError('');
    setSuccessMsg('');
    setSubmitting(true);

    try {
      const pred = await submitMatchPrediction({
        matchId: 'demo',
        token,
        innings: activeInnings,
        over: upcomingOver,
        bucket: selectedBucket,
      });
      setMyPredictions((prev) => [pred, ...prev]);
      setSuccessMsg(`Prediction "${pred.bucket}" locked in for Over ${pred.over_number + 1}!`);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="panel-card" aria-label="Over Predictions">
      <div className="panel-card__header">
        <div>
          <h2 className="panel-card__title">Over Predictions</h2>
          <p className="panel-card__subtitle">
            {isOverAvailable
              ? `Predict runs in Over ${upcomingOver + 1} (Innings ${activeInnings})`
              : 'No upcoming over available'}
          </p>
        </div>
        {isCurrentOverLocked && (
          <span className="badge badge--warn">Over {maxOverStarted + 1} Locked</span>
        )}
      </div>

      {lastOverCompleted && (
        <div className="over-result-banner">
          Over {lastOverCompleted.over_number + 1} completed: {lastOverCompleted.runs_in_over} runs (
          <strong>{lastOverCompleted.actual_bucket}</strong>)
        </div>
      )}

      {error && (
        <div className="form-alert" role="alert">
          {error}
        </div>
      )}

      {successMsg && <div className="form-success">{successMsg}</div>}

      {user?.role !== 'FAN' ? (
        <p className="status-card__detail">Only FAN accounts can submit over predictions.</p>
      ) : existingForUpcoming ? (
        <div className="submitted-box">
          <span>Your prediction for Over {upcomingOver + 1}:</span>
          <span className="badge badge--success">{existingForUpcoming.bucket}</span>
        </div>
      ) : (
        <div className="prediction-controls">
          <div className="bucket-group" role="group" aria-label="Run buckets">
            {BUCKETS.map((bucket) => (
              <button
                key={bucket}
                type="button"
                className={`bucket-btn ${selectedBucket === bucket ? 'bucket-btn--active' : ''}`}
                onClick={() => setSelectedBucket(bucket)}
                disabled={submitting || !isOverAvailable}
              >
                {bucket} runs
              </button>
            ))}
          </div>

          <button
            type="button"
            className="btn btn--primary"
            onClick={handleSubmit}
            disabled={submitting || !isOverAvailable}
          >
            {submitting ? 'Submitting...' : `Submit for Over ${upcomingOver + 1}`}
          </button>
        </div>
      )}

      <div className="my-predictions">
        <h3 className="my-predictions__title">Your Predictions</h3>
        {loading ? (
          <p className="status-card__detail">Loading predictions...</p>
        ) : myPredictions.length === 0 ? (
          <p className="status-card__detail">No predictions submitted yet.</p>
        ) : (
          <ul className="my-predictions__list">
            {myPredictions.slice(0, 6).map((p) => (
              <li key={p.id} className="my-predictions__item">
                <span>
                  Inn {p.innings} • Over {p.over_number + 1} ({p.bucket})
                </span>
                <span
                  className={`badge ${
                    p.points === 10
                      ? 'badge--success'
                      : p.points === 3
                      ? 'badge--warn'
                      : p.points === 0
                      ? 'badge--error'
                      : 'badge--neutral'
                  }`}
                >
                  {p.points === null ? 'Pending' : `+${p.points} pts`}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
