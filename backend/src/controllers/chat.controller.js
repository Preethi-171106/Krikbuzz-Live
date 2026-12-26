const { pool } = require('../config/db');
const { moderateChatMessage } = require('../services/geminiModeration.service');
const { broadcastEvent } = require('../websocket/wsServer');

const MAX_CHAT_LENGTH = 500;

/**
 * POST /api/matches/:id/chat
 * Validates, moderates via Gemini AI, persists to PostgreSQL, and broadcasts via WebSocket.
 */
async function postChatMessage(req, res, next) {
  try {
    const matchId = req.params.id;
    const matchCheck = await pool.query('SELECT id FROM matches WHERE id = $1', [matchId]);
    if (matchCheck.rowCount === 0) {
      return res.status(404).json({ error: 'Match not found' });
    }

    const rawText = req.body?.text;
    if (typeof rawText !== 'string' || !rawText.trim()) {
      return res.status(422).json({ error: 'Message text is required' });
    }

    const text = rawText.trim();
    if (text.length > MAX_CHAT_LENGTH) {
      return res.status(422).json({
        error: `Message must be ${MAX_CHAT_LENGTH} characters or fewer`,
      });
    }

    const modResult = await moderateChatMessage(text);
    if (!modResult.allowed) {
      return res.status(422).json({
        error: modResult.reason || 'Message rejected by AI moderation',
      });
    }

    const insertRes = await pool.query(
      `INSERT INTO chat_messages (match_id, user_id, message, moderation_status)
       VALUES ($1, $2, $3, 'APPROVED')
       RETURNING id, match_id, user_id, message, created_at`,
      [matchId, req.user.id, text]
    );

    const row = insertRes.rows[0];
    const message = {
      id: row.id,
      userId: row.user_id,
      userName: req.user.name,
      text: row.message,
      createdAt: row.created_at,
    };

    broadcastEvent(matchId, {
      type: 'chat_message',
      matchId,
      message,
    });

    return res.status(201).json({ message });
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ error: err.message });
    }
    return next(err);
  }
}

/**
 * GET /api/matches/:id/chat?limit=50&before=
 * Returns recent approved chat messages in chronological order.
 */
async function getChatHistory(req, res, next) {
  try {
    const matchId = req.params.id;
    const matchCheck = await pool.query('SELECT id FROM matches WHERE id = $1', [matchId]);
    if (matchCheck.rowCount === 0) {
      return res.status(404).json({ error: 'Match not found' });
    }

    const limitRaw = Number(req.query.limit);
    const limit = Number.isFinite(limitRaw) && limitRaw > 0 ? Math.min(Math.floor(limitRaw), 100) : 50;

    const beforeRaw = Number(req.query.before);
    const hasBefore = Number.isFinite(beforeRaw) && beforeRaw > 0;

    const queryText = hasBefore
      ? `SELECT c.id, c.user_id, u.name AS user_name, c.message, c.created_at
         FROM chat_messages c
         JOIN users u ON u.id = c.user_id
         WHERE c.match_id = $1 AND c.moderation_status = 'APPROVED' AND c.id < $2
         ORDER BY c.created_at DESC, c.id DESC
         LIMIT $3`
      : `SELECT c.id, c.user_id, u.name AS user_name, c.message, c.created_at
         FROM chat_messages c
         JOIN users u ON u.id = c.user_id
         WHERE c.match_id = $1 AND c.moderation_status = 'APPROVED'
         ORDER BY c.created_at DESC, c.id DESC
         LIMIT $2`;

    const params = hasBefore ? [matchId, Math.floor(beforeRaw), limit] : [matchId, limit];
    const { rows } = await pool.query(queryText, params);

    const messages = rows.reverse().map((r) => ({
      id: r.id,
      userId: r.user_id,
      userName: r.user_name,
      text: r.message,
      createdAt: r.created_at,
    }));

    return res.status(200).json({ messages });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  postChatMessage,
  getChatHistory,
};
