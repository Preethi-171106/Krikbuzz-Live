import { useEffect, useState } from 'react';
import { fetchLeaderboard } from '../services/predictionService';

export function LeaderboardCard({ leaderboardUpdate, reconnectCount = 0, matchResetCount = 0 }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetchLeaderboard('demo')
      .then((data) => {
        if (active) setRows(data);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [reconnectCount, matchResetCount]);

  useEffect(() => {
    if (Array.isArray(leaderboardUpdate)) {
      setRows(leaderboardUpdate);
    }
  }, [leaderboardUpdate]);

  return (
    <section className="panel-card" aria-label="Live Leaderboard">
      <div className="panel-card__header">
        <div>
          <h2 className="panel-card__title">Live Leaderboard</h2>
          <p className="panel-card__subtitle">10 pts exact • 3 pts adjacent</p>
        </div>
      </div>

      {loading ? (
        <p className="status-card__detail">Loading leaderboard...</p>
      ) : rows.length === 0 ? (
        <p className="status-card__detail">No predictions scored yet.</p>
      ) : (
        <div className="leaderboard-table-wrap">
          <table className="leaderboard-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Fan</th>
                <th>Exact</th>
                <th>Total</th>
                <th>Pts</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.user_id}>
                  <td>{row.rank}</td>
                  <td>{row.name}</td>
                  <td>{row.correct_predictions}</td>
                  <td>{row.total_predictions}</td>
                  <td className="leaderboard-table__pts">{row.total_points}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
