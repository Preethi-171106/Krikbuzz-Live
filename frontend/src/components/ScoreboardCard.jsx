import React from 'react';

function formatOvers(legalBalls) {
  const completed = Math.floor(legalBalls / 6);
  const rem = legalBalls % 6;
  return `${completed}.${rem}`;
}

function summarizeInnings(balls, fallbackInnings) {
  if (balls.length === 0 && fallbackInnings) {
    return {
      runs: Number(fallbackInnings.runs) || 0,
      wickets: Number(fallbackInnings.wickets) || 0,
      overs: fallbackInnings.overs || '0.0',
      legalBalls: Number(fallbackInnings.legal_balls) || 0,
    };
  }

  let runs = 0;
  let wickets = 0;
  let legalBalls = 0;
  for (const b of balls) {
    runs += (Number(b.runs_batter) || 0) + (Number(b.extras) || 0);
    if (b.wicket) wickets += 1;
    if (b.is_legal) legalBalls += 1;
  }

  return {
    runs,
    wickets,
    overs: formatOvers(legalBalls),
    legalBalls,
  };
}

export function ScoreboardCard({ matchData, balls, latestBall, connectionStatus, lastSeq }) {
  const match = matchData?.match;
  const activeInningsNum = latestBall?.innings || match?.current_innings || 1;
  const activeInningsBalls = balls.filter((b) => b.innings === activeInningsNum);
  const activeSummary = summarizeInnings(activeInningsBalls, matchData?.scoreboard);

  const runRate =
    activeSummary.legalBalls > 0
      ? ((activeSummary.runs * 6) / activeSummary.legalBalls).toFixed(2)
      : '0.00';

  const currentInningsInfo =
    matchData?.innings?.find((i) => i.innings_number === activeInningsNum) || null;
  const battingTeam = currentInningsInfo?.batting_team || match?.team_a || 'Team A';
  const bowlingTeam = currentInningsInfo?.bowling_team || match?.team_b || 'Team B';

  const innings1Info = matchData?.innings?.find((i) => i.innings_number === 1) || null;
  const innings1Balls = balls.filter((b) => b.innings === 1);
  const innings1Summary =
    activeInningsNum === 2 ? summarizeInnings(innings1Balls, innings1Info) : null;

  const targetRuns =
    activeInningsNum === 2
      ? currentInningsInfo?.target_runs || (innings1Summary ? innings1Summary.runs + 1 : null)
      : null;
  const runsRequired = targetRuns !== null ? Math.max(0, targetRuns - activeSummary.runs) : null;
  const ballsRemaining =
    activeInningsNum === 2
      ? Math.max(0, (match?.overs_limit || 20) * 6 - activeSummary.legalBalls)
      : null;

  const statusTone =
    connectionStatus === 'Connected'
      ? 'badge--success'
      : connectionStatus === 'Reconnecting'
      ? 'badge--warn'
      : 'badge--error';

  return (
    <section className="scoreboard-card" aria-label="Live Scoreboard">
      <div className="scoreboard-card__top">
        <div>
          <span className="hero-panel__eyebrow">
            {match?.format || 'T20'} • Innings {activeInningsNum} • {match?.status || 'LIVE'}
          </span>
          <h1 className="scoreboard-card__title">{match?.title || 'Live Match Centre'}</h1>
          <p className="scoreboard-card__teams">
            {battingTeam} vs {bowlingTeam}
          </p>
        </div>

        <div className="scoreboard-card__conn">
          <span className={`badge ${statusTone}`}>{connectionStatus}</span>
          <span className="scoreboard-card__seq">Seq #{lastSeq}</span>
        </div>
      </div>

      {activeInningsNum === 2 && innings1Summary && (
        <div className="chase-banner" aria-label="First innings and chase summary">
          <span>
            <strong>1st Innings ({innings1Info?.batting_team || match?.team_a}):</strong>{' '}
            {innings1Summary.runs}/{innings1Summary.wickets} ({innings1Summary.overs} ov)
          </span>
          {targetRuns !== null && (
            <span>
              <strong>Target:</strong> {targetRuns}
            </span>
          )}
          {runsRequired !== null && (
            <span className="chase-banner__req">
              {match?.result_text
                ? match.result_text
                : runsRequired === 0
                ? 'Target reached!'
                : `Need ${runsRequired} run${runsRequired === 1 ? '' : 's'} from ${ballsRemaining} ball${ballsRemaining === 1 ? '' : 's'}`}
            </span>
          )}
        </div>
      )}

      <div className="scoreboard-card__score-row">
        <div className="scoreboard-card__main-score">
          <span className="scoreboard-card__batting">{battingTeam}</span>
          <span className="scoreboard-card__runs">
            {activeSummary.runs}/{activeSummary.wickets}
          </span>
          <span className="scoreboard-card__overs">({activeSummary.overs} ov)</span>
        </div>

        <div className="scoreboard-card__metrics">
          <div className="metric-box">
            <span className="metric-box__label">CRR</span>
            <span className="metric-box__value">{runRate}</span>
          </div>
          {targetRuns !== null && (
            <div className="metric-box">
              <span className="metric-box__label">Target</span>
              <span className="metric-box__value">{targetRuns}</span>
            </div>
          )}
        </div>
      </div>

      {latestBall && (
        <div className="latest-ball" aria-live="polite">
          <span className="latest-ball__label">Latest Ball</span>
          <span className="latest-ball__pill">
            {latestBall.over_number}.{latestBall.ball_number}
          </span>
          <span className="latest-ball__text">{latestBall.commentary}</span>
        </div>
      )}
    </section>
  );
}
