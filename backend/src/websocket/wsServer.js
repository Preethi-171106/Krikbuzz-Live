const { WebSocket, WebSocketServer } = require('ws');
const { pool } = require('../config/db');

/** @type {Map<string, Set<{ ws: WebSocket, matchId: string, lastSentSeq: number, isReplaying: boolean, buffer: Array }>>} */
const matchSubscribers = new Map();

function formatBallMessage(matchId, ballRow) {
  return {
    type: 'ball',
    matchId,
    seq: ballRow.seq,
    ball: {
      id: ballRow.id,
      innings: ballRow.innings,
      over_number: ballRow.over_number,
      ball_number: ballRow.ball_number,
      batter: ballRow.batter,
      bowler: ballRow.bowler,
      runs_batter: ballRow.runs_batter,
      extras: ballRow.extras,
      total_runs: ballRow.total_runs,
      wicket: ballRow.wicket,
      dismissal_type: ballRow.dismissal_type,
      is_legal: ballRow.is_legal,
      commentary: ballRow.commentary,
      created_at: ballRow.created_at,
    },
  };
}

function addSubscriber(matchId, clientState) {
  if (!matchSubscribers.has(matchId)) {
    matchSubscribers.set(matchId, new Set());
  }
  matchSubscribers.get(matchId).add(clientState);
}

function removeSubscriber(matchId, clientState) {
  const subs = matchSubscribers.get(matchId);
  if (!subs) return;
  subs.delete(clientState);
  if (subs.size === 0) {
    matchSubscribers.delete(matchId);
  }
}

function sendBallToClient(clientState, ballRow) {
  if (clientState.ws.readyState !== WebSocket.OPEN) return;
  if (ballRow.seq <= clientState.lastSentSeq) return;

  clientState.ws.send(JSON.stringify(formatBallMessage(clientState.matchId, ballRow)));
  clientState.lastSentSeq = ballRow.seq;
}

/**
 * Broadcast a committed ball to all connected subscribers for that match.
 * Buffers for clients currently finishing initial replay so no balls are lost or duplicated.
 * @param {string} matchId
 * @param {object} ballRow
 */
function broadcastBall(matchId, ballRow) {
  const subs = matchSubscribers.get(matchId);
  if (!subs || subs.size === 0) return;

  for (const clientState of subs) {
    if (clientState.isReplaying) {
      clientState.buffer.push(ballRow);
    } else {
      sendBallToClient(clientState, ballRow);
    }
  }
}

/**
 * Broadcast a non-ball event (e.g. over_completed, leaderboard_update) to all
 * open subscribers for a match without affecting ball sequence tracking.
 * @param {string} matchId
 * @param {object} payload
 */
function broadcastEvent(matchId, payload) {
  const subs = matchSubscribers.get(matchId);
  if (!subs || subs.size === 0) return;

  const serialized = JSON.stringify(payload);
  for (const clientState of subs) {
    if (clientState.ws.readyState === WebSocket.OPEN) {
      clientState.ws.send(serialized);
    }
  }
}

/**
 * Initialize the native WebSocket server at /ws?matchId=demo&since=0.
 * @param {import('http').Server} server
 * @returns {WebSocketServer}
 */
function initWebSocketServer(server) {
  const wss = new WebSocketServer({
    server,
    path: '/ws',
  });

  wss.on('connection', async (ws, req) => {
    const parsedUrl = new URL(req.url || '/ws', 'http://localhost');
    const matchId = (parsedUrl.searchParams.get('matchId') || 'demo').trim();
    const sinceRaw = Number(parsedUrl.searchParams.get('since'));
    const since = Number.isFinite(sinceRaw) && sinceRaw >= 0 ? Math.floor(sinceRaw) : 0;

    const clientState = {
      ws,
      matchId,
      lastSentSeq: since,
      isReplaying: true,
      buffer: [],
    };

    ws.on('message', (raw) => {
      try {
        const message = JSON.parse(raw.toString());
        if (message.type === 'ping') {
          ws.send(JSON.stringify({ type: 'pong', timestamp: Date.now() }));
        }
      } catch {
        ws.send(JSON.stringify({ type: 'error', message: 'Invalid JSON payload' }));
      }
    });

    ws.on('close', () => {
      removeSubscriber(matchId, clientState);
    });

    ws.on('error', (err) => {
      console.error('[WS] Socket error:', err.message);
      removeSubscriber(matchId, clientState);
    });

    try {
      const matchCheck = await pool.query('SELECT id FROM matches WHERE id = $1', [matchId]);
      if (matchCheck.rowCount === 0) {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'error', message: `Match '${matchId}' not found` }));
          ws.close(1008, 'Match not found');
        }
        return;
      }

      // Register before querying balls so any live commit during replay is buffered cleanly
      addSubscriber(matchId, clientState);

      if (ws.readyState === WebSocket.OPEN) {
        ws.send(
          JSON.stringify({
            type: 'connection',
            status: 'connected',
            path: '/ws',
            matchId,
            since,
          })
        );
      }

      const replayRes = await pool.query(
        `SELECT id, match_id, innings, seq, over_number, ball_number,
                batter, bowler, runs_batter, extras, total_runs,
                wicket, dismissal_type, is_legal, commentary, created_at
         FROM balls
         WHERE match_id = $1 AND seq > $2
         ORDER BY seq ASC`,
        [matchId, since]
      );

      for (const row of replayRes.rows) {
        sendBallToClient(clientState, row);
      }

      // Drain any live deliveries buffered while replay was running
      clientState.buffer.sort((a, b) => a.seq - b.seq);
      for (const bufferedRow of clientState.buffer) {
        sendBallToClient(clientState, bufferedRow);
      }
      clientState.buffer = [];
      clientState.isReplaying = false;
    } catch (err) {
      console.error('[WS] Connection setup error:', err.message);
      removeSubscriber(matchId, clientState);
      if (ws.readyState === WebSocket.OPEN) {
        ws.close(1011, 'Internal server error');
      }
    }
  });

  console.log('[WS] WebSocket server initialized at /ws');
  return wss;
}

module.exports = {
  initWebSocketServer,
  broadcastBall,
  broadcastEvent,
};
