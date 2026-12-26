const { pool } = require('../config/db');
const { formatCricketOvers } = require('./scoreboard.service');
const { scoreCompletedOver, getLeaderboard } = require('./prediction.service');
const { generateAndBroadcastBallCommentary } = require('./geminiCommentary.service');
const { broadcastBall, broadcastEvent } = require('../websocket/wsServer');

const SIMULATOR_INTERVAL_MS = 2500;
const DEMO_MATCH_ID = 'demo';

const TEAM_PLAYERS = {
  India: {
    batters: ['Rohit Sharma', 'Shubman Gill', 'Virat Kohli', 'Suryakumar Yadav', 'Hardik Pandya', 'Ravindra Jadeja'],
    bowlers: ['Jasprit Bumrah', 'Mohammed Siraj', 'Arshdeep Singh', 'Kuldeep Yadav', 'Hardik Pandya'],
  },
  Australia: {
    batters: ['Travis Head', 'Mitchell Marsh', 'Steve Smith', 'Glenn Maxwell', 'Marcus Stoinis', 'Josh Inglis'],
    bowlers: ['Pat Cummins', 'Mitchell Starc', 'Josh Hazlewood', 'Adam Zampa', 'Marcus Stoinis'],
  },
};

const DISMISSAL_TYPES = ['caught', 'bowled', 'lbw', 'run out'];

let simulatorTimer = null;
let isGenerating = false;

function pickOutcome() {
  const roll = Math.random();
  if (roll < 0.28) return { runsBatter: 0, extras: 0, wicket: false, isLegal: true, tag: 'DOT' };
  if (roll < 0.58) return { runsBatter: 1, extras: 0, wicket: false, isLegal: true, tag: 'SINGLE' };
  if (roll < 0.72) return { runsBatter: 2, extras: 0, wicket: false, isLegal: true, tag: 'DOUBLE' };
  if (roll < 0.75) return { runsBatter: 3, extras: 0, wicket: false, isLegal: true, tag: 'TRIPLE' };
  if (roll < 0.86) return { runsBatter: 4, extras: 0, wicket: false, isLegal: true, tag: 'FOUR' };
  if (roll < 0.92) return { runsBatter: 6, extras: 0, wicket: false, isLegal: true, tag: 'SIX' };
  if (roll < 0.95) return { runsBatter: 0, extras: 1, wicket: false, isLegal: false, tag: 'WIDE' };
  if (roll < 0.97) return { runsBatter: 0, extras: 1, wicket: false, isLegal: false, tag: 'NOBALL' };
  return { runsBatter: 0, extras: 0, wicket: true, isLegal: true, tag: 'WICKET' };
}

function buildCommentary({ bowler, batter, outcome, dismissalType, overLabel }) {
  switch (outcome.tag) {
    case 'FOUR':
      return `${overLabel} ${bowler} to ${batter}, FOUR! Cracked cleanly through the gap.`;
    case 'SIX':
      return `${overLabel} ${bowler} to ${batter}, SIX! Launched high over deep mid-wicket.`;
    case 'WIDE':
      return `${overLabel} ${bowler} to ${batter}, WIDE! Drifts down the leg side, extra run.`;
    case 'NOBALL':
      return `${overLabel} ${bowler} to ${batter}, NO BALL! Oversteps the crease, free hit coming up.`;
    case 'WICKET':
      return `${overLabel} ${bowler} to ${batter}, OUT (${dismissalType})! Big breakthrough!`;
    case 'DOT':
      return `${overLabel} ${bowler} to ${batter}, no run. Good tight line.`;
    default:
      return `${overLabel} ${bowler} to ${batter}, ${outcome.runsBatter} run${outcome.runsBatter > 1 ? 's' : ''}.`;
  }
}

/**
 * Generate and persist exactly one cricket delivery for the given match.
 * Safe against concurrent ticks and restarts via row locking + MAX(seq).
 * @param {string} matchId
 */
async function generateNextBall(matchId = DEMO_MATCH_ID) {
  if (isGenerating) return null;
  isGenerating = true;

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const matchRes = await client.query('SELECT * FROM matches WHERE id = $1 FOR UPDATE', [matchId]);
    if (matchRes.rowCount === 0) {
      await client.query('ROLLBACK');
      return null;
    }

    const match = matchRes.rows[0];
    if (match.status !== 'LIVE') {
      await client.query('ROLLBACK');
      return null;
    }

    const inningsRes = await client.query(
      'SELECT * FROM innings WHERE match_id = $1 AND innings_number = $2 FOR UPDATE',
      [matchId, match.current_innings]
    );
    if (inningsRes.rowCount === 0) {
      await client.query('ROLLBACK');
      return null;
    }
    const currentInnings = inningsRes.rows[0];

    const statsRes = await client.query(
      `SELECT
         COALESCE(MAX(seq), 0)::int AS max_seq,
         COALESCE(SUM(CASE WHEN innings = $2 THEN runs_batter + extras ELSE 0 END), 0)::int AS inn_runs,
         COALESCE(SUM(CASE WHEN innings = $2 AND wicket THEN 1 ELSE 0 END), 0)::int AS inn_wickets,
         COALESCE(SUM(CASE WHEN innings = $2 AND is_legal THEN 1 ELSE 0 END), 0)::int AS inn_legal_balls
       FROM balls
       WHERE match_id = $1`,
      [matchId, match.current_innings]
    );

    const { max_seq, inn_runs, inn_wickets, inn_legal_balls } = statsRes.rows[0];
    const nextSeq = max_seq + 1;

    const outcome = pickOutcome();
    const overNumber = Math.floor(inn_legal_balls / 6);
    const ballNumber = outcome.isLegal ? (inn_legal_balls % 6) + 1 : inn_legal_balls % 6;
    const overLabel = `${overNumber}.${ballNumber}`;

    const battingPool = TEAM_PLAYERS[currentInnings.batting_team]?.batters || ['Batter 1', 'Batter 2'];
    const bowlingPool = TEAM_PLAYERS[currentInnings.bowling_team]?.bowlers || ['Bowler 1'];
    const batter = battingPool[inn_wickets % battingPool.length];
    const bowler = bowlingPool[overNumber % bowlingPool.length];
    const dismissalType = outcome.wicket
      ? DISMISSAL_TYPES[Math.floor(Math.random() * DISMISSAL_TYPES.length)]
      : null;

    const totalRunsOnBall = outcome.runsBatter + outcome.extras;
    const commentary = buildCommentary({ bowler, batter, outcome, dismissalType, overLabel });

    const insertRes = await client.query(
      `INSERT INTO balls (
         match_id, innings, seq, over_number, ball_number,
         batter, bowler, runs_batter, extras, total_runs,
         wicket, dismissal_type, is_legal, commentary
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
       RETURNING *`,
      [
        matchId,
        match.current_innings,
        nextSeq,
        overNumber,
        ballNumber,
        batter,
        bowler,
        outcome.runsBatter,
        outcome.extras,
        totalRunsOnBall,
        outcome.wicket,
        dismissalType,
        outcome.isLegal,
        commentary,
      ]
    );

    const newRuns = inn_runs + totalRunsOnBall;
    const newWickets = inn_wickets + (outcome.wicket ? 1 : 0);
    const newLegalBalls = inn_legal_balls + (outcome.isLegal ? 1 : 0);
    const maxBalls = match.overs_limit * 6;

    const innings1Ended =
      match.current_innings === 1 && (newWickets >= 10 || newLegalBalls >= maxBalls);
    const innings2Ended =
      match.current_innings === 2 &&
      ((currentInnings.target_runs && newRuns >= currentInnings.target_runs) ||
        newWickets >= 10 ||
        newLegalBalls >= maxBalls);
    const inningsCompleted = innings1Ended || innings2Ended;
    const overCompleted =
      (outcome.isLegal && newLegalBalls > 0 && newLegalBalls % 6 === 0) || inningsCompleted;

    if (innings1Ended) {
      await client.query(
        'UPDATE innings SET is_completed = TRUE WHERE match_id = $1 AND innings_number = 1',
        [matchId]
      );
      await client.query(
        `INSERT INTO innings (match_id, innings_number, batting_team, bowling_team, target_runs)
         VALUES ($1, 2, $2, $3, $4)
         ON CONFLICT (match_id, innings_number) DO NOTHING`,
        [matchId, match.team_b, match.team_a, newRuns + 1]
      );
      await client.query(
        'UPDATE matches SET current_innings = 2, updated_at = NOW() WHERE id = $1',
        [matchId]
      );
    } else if (innings2Ended) {
      await client.query(
        'UPDATE innings SET is_completed = TRUE WHERE match_id = $1 AND innings_number = 2',
        [matchId]
      );

      let resultText = 'Match tied';
      if (currentInnings.target_runs && newRuns >= currentInnings.target_runs) {
        resultText = `${currentInnings.batting_team} won by ${10 - newWickets} wickets (${formatCricketOvers(newLegalBalls)} ov)`;
      } else if (currentInnings.target_runs && newRuns < currentInnings.target_runs - 1) {
        resultText = `${currentInnings.bowling_team} won by ${currentInnings.target_runs - 1 - newRuns} runs`;
      }

      await client.query(
        `UPDATE matches SET status = 'COMPLETED', result_text = $2, updated_at = NOW() WHERE id = $1`,
        [matchId, resultText]
      );
    }

    let overSummary = null;
    if (overCompleted) {
      overSummary = await scoreCompletedOver(client, matchId, match.current_innings, overNumber);
    }

    await client.query('COMMIT');
    const committedBall = insertRes.rows[0];
    broadcastBall(matchId, committedBall);

    // Fire-and-forget async AI commentary so simulator never blocks on Gemini
    void generateAndBroadcastBallCommentary(matchId, committedBall);

    if (overSummary) {
      broadcastEvent(matchId, {
        type: 'over_completed',
        matchId,
        ...overSummary,
      });
      const leaderboard = await getLeaderboard(matchId);
      broadcastEvent(matchId, {
        type: 'leaderboard_update',
        matchId,
        leaderboard,
      });
    }

    return committedBall;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('[SIM] Failed to generate ball:', err.message);
    return null;
  } finally {
    client.release();
    isGenerating = false;
  }
}

function startSimulator(matchId = DEMO_MATCH_ID) {
  if (simulatorTimer) return;
  simulatorTimer = setInterval(() => {
    generateNextBall(matchId);
  }, SIMULATOR_INTERVAL_MS);
  console.log(`[SIM] Cricket ball simulator started for '${matchId}' (every ${SIMULATOR_INTERVAL_MS}ms)`);
}

function stopSimulator() {
  if (simulatorTimer) {
    clearInterval(simulatorTimer);
    simulatorTimer = null;
    console.log('[SIM] Cricket ball simulator stopped');
  }
}

function isSimulatorRunning() {
  return Boolean(simulatorTimer);
}

/**
 * Reset a match (e.g. 'demo') safely in a transaction:
 * - Stops the simulator (does NOT auto-restart it)
 * - Removes dependent predictions, chat_messages, balls, and innings without FK errors
 * - Resets match status to LIVE, current_innings to 1, and recreates innings 1
 * @param {string} matchId
 */
async function resetMatch(matchId = DEMO_MATCH_ID) {
  stopSimulator();

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const matchRes = await client.query('SELECT * FROM matches WHERE id = $1 FOR UPDATE', [matchId]);
    if (matchRes.rowCount === 0) {
      await client.query('ROLLBACK');
      const err = new Error('Match not found');
      err.status = 404;
      throw err;
    }

    const match = matchRes.rows[0];

    await client.query('DELETE FROM predictions WHERE match_id = $1', [matchId]);
    await client.query('DELETE FROM chat_messages WHERE match_id = $1', [matchId]);
    await client.query('DELETE FROM balls WHERE match_id = $1', [matchId]);
    await client.query('DELETE FROM innings WHERE match_id = $1', [matchId]);

    await client.query(
      `UPDATE matches
       SET status = 'LIVE', current_innings = 1, result_text = NULL, updated_at = NOW()
       WHERE id = $1`,
      [matchId]
    );

    await client.query(
      `INSERT INTO innings (match_id, innings_number, batting_team, bowling_team)
       VALUES ($1, 1, $2, $3)`,
      [matchId, match.team_a, match.team_b]
    );

    await client.query('COMMIT');

    broadcastEvent(matchId, { type: 'match_reset', matchId });
    broadcastEvent(matchId, { type: 'leaderboard_update', matchId, leaderboard: [] });

    return { matchId, status: 'LIVE', current_innings: 1, running: false };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

module.exports = {
  DEMO_MATCH_ID,
  SIMULATOR_INTERVAL_MS,
  generateNextBall,
  startSimulator,
  stopSimulator,
  isSimulatorRunning,
  resetMatch,
};
