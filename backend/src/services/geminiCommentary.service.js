const { pool } = require('../config/db');
const env = require('../config/env');
const { broadcastEvent } = require('../websocket/wsServer');

const inFlightSeqs = new Set();

/**
 * Deterministic fallback commentary built strictly from stored ball data.
 * @param {object} ball
 * @returns {string}
 */
function buildFallbackCommentary(ball) {
  const overLabel = `${ball.over_number}.${ball.ball_number}`;
  if (ball.wicket) {
    return `${overLabel} ${ball.bowler} to ${ball.batter}, OUT (${ball.dismissal_type || 'wicket'})!`;
  }
  if (!ball.is_legal) {
    return `${overLabel} ${ball.bowler} to ${ball.batter}, extra (${ball.extras} run${ball.extras > 1 ? 's' : ''}).`;
  }
  if (ball.runs_batter === 6) {
    return `${overLabel} ${ball.bowler} to ${ball.batter}, SIX runs!`;
  }
  if (ball.runs_batter === 4) {
    return `${overLabel} ${ball.bowler} to ${ball.batter}, FOUR runs!`;
  }
  if (ball.total_runs === 0) {
    return `${overLabel} ${ball.bowler} to ${ball.batter}, dot ball.`;
  }
  return `${overLabel} ${ball.bowler} to ${ball.batter}, ${ball.total_runs} run${ball.total_runs > 1 ? 's' : ''}.`;
}

/**
 * Generate one concise AI commentary line using ONLY actual delivery fields.
 * Falls back cleanly on missing key, timeout, or API error.
 */
async function generateAICommentaryText(ball, options = {}) {
  const apiKey = options.apiKey !== undefined ? options.apiKey : env.gemini.apiKey;
  const model = options.model || env.gemini.model || 'gemini-2.5-flash';
  const fetchFn = options.fetchImpl || fetch;

  if (!apiKey) {
    return buildFallbackCommentary(ball);
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const deliveryFacts = {
    innings: ball.innings,
    over: `${ball.over_number}.${ball.ball_number}`,
    batter: ball.batter,
    bowler: ball.bowler,
    runs_batter: ball.runs_batter,
    extras: ball.extras,
    total_runs: ball.total_runs,
    wicket: ball.wicket,
    dismissal_type: ball.dismissal_type,
    is_legal: ball.is_legal,
  };

  try {
    const response = await fetchFn(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(4000),
      body: JSON.stringify({
        systemInstruction: {
          parts: [
            {
              text: 'You are a live cricket commentator. Write ONE concise, engaging commentary sentence (max 22 words) using ONLY the provided delivery JSON. Never invent events, scores, or player actions.',
            },
          ],
        },
        contents: [
          {
            role: 'user',
            parts: [{ text: `Delivery: ${JSON.stringify(deliveryFacts)}` }],
          },
        ],
        generationConfig: {
          temperature: 0.3,
          maxOutputTokens: 60,
        },
      }),
    });

    if (!response || !response.ok) {
      return buildFallbackCommentary(ball);
    }

    const data = await response.json();
    const line = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    if (!line) {
      return buildFallbackCommentary(ball);
    }
    return line.replace(/\s+/g, ' ');
  } catch {
    return buildFallbackCommentary(ball);
  }
}

/**
 * Asynchronously generate, persist, and broadcast AI commentary for a committed ball.
 * Deduplicated per (matchId, seq) so commentary is never generated twice for the same ball.
 */
async function generateAndBroadcastBallCommentary(matchId, ball, options = {}) {
  const key = `${matchId}:${ball.seq}`;
  if (inFlightSeqs.has(key)) {
    return null;
  }
  inFlightSeqs.add(key);

  try {
    const commentary = await generateAICommentaryText(ball, options);
    await pool.query(
      'UPDATE balls SET commentary = $1 WHERE match_id = $2 AND seq = $3',
      [commentary, matchId, ball.seq]
    );

    broadcastEvent(matchId, {
      type: 'commentary_update',
      matchId,
      seq: ball.seq,
      commentary,
    });

    return commentary;
  } catch (err) {
    console.error(`[AI-COMM] Error for ${key}:`, err.message);
    return null;
  } finally {
    inFlightSeqs.delete(key);
  }
}

module.exports = {
  buildFallbackCommentary,
  generateAICommentaryText,
  generateAndBroadcastBallCommentary,
};
