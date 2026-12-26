import React from 'react';

export function StatusCard({ title, value, detail, tone = 'neutral' }) {
  return (
    <article className="status-card">
      <div className="status-card__header">
        <h2 className="status-card__title">{title}</h2>
        <span className={`badge badge--${tone}`}>{value}</span>
      </div>
      {detail && <p className="status-card__detail">{detail}</p>}
    </article>
  );
}
