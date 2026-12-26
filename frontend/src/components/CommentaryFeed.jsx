import React from 'react';

function getOutcomeBadge(ball) {
  if (ball.wicket) return { label: 'W', cls: 'ball-badge--wicket' };
  if (!ball.is_legal) return { label: `${ball.total_runs}EX`, cls: 'ball-badge--extra' };
  if (ball.runs_batter === 6) return { label: '6', cls: 'ball-badge--six' };
  if (ball.runs_batter === 4) return { label: '4', cls: 'ball-badge--four' };
  return { label: String(ball.total_runs), cls: 'ball-badge--normal' };
}

export function CommentaryFeed({ balls }) {
  const ordered = [...balls].reverse();

  return (
    <section className="commentary-panel" aria-label="Ball-by-ball commentary">
      <div className="commentary-panel__header">
        <h2 className="commentary-panel__title">Ball-by-Ball Commentary</h2>
        <span className="commentary-panel__count">{balls.length} deliveries</span>
      </div>

      {ordered.length === 0 ? (
        <p className="status-card__detail">Waiting for live deliveries...</p>
      ) : (
        <ul className="commentary-list">
          {ordered.map((ball) => {
            const badge = getOutcomeBadge(ball);
            return (
              <li key={ball.seq} className="commentary-item">
                <div className="commentary-item__left">
                  <span className="commentary-item__over">
                    {ball.over_number}.{ball.ball_number}
                  </span>
                  <span className={`ball-badge ${badge.cls}`}>{badge.label}</span>
                </div>
                <div className="commentary-item__body">
                  <p className="commentary-item__text">{ball.commentary}</p>
                  <span className="commentary-item__meta">
                    Innings {ball.innings} • Seq #{ball.seq}
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
