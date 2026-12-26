const env = require('../config/env');

class ModerationUnavailableError extends Error {
  constructor(message = 'Chat moderation service is unavailable') {
    super(message);
    this.name = 'ModerationUnavailableError';
    this.status = 503;
  }
}

const MODERATION_PROMPT = `You are a strict content moderator for a live cricket fan chat.
Evaluate the user message and reject it if it contains:
- Abusive language, profanity, harassment, or personal attacks
- Hate speech, slurs, or discrimination
- Threats of violence or self-harm
- Sexually explicit content

Respond ONLY with valid JSON matching:
{"allowed": boolean, "reason": "short explanation"}`;

/**
 * Moderate a fan chat message using the Gemini API.
 * Fails closed: if the API key is missing or Gemini fails, throws ModerationUnavailableError
 * so unmoderated messages are never silently accepted.
 *
 * @param {string} text
 * @param {{ fetchImpl?: typeof fetch, apiKey?: string, model?: string }} [options]
 * @returns {Promise<{ allowed: boolean, reason?: string }>}
 */
async function moderateChatMessage(text, options = {}) {
  const apiKey = options.apiKey !== undefined ? options.apiKey : env.gemini.apiKey;
  const model = options.model || env.gemini.model || 'gemini-2.5-flash';
  const fetchFn = options.fetchImpl || fetch;

  if (!apiKey) {
    throw new ModerationUnavailableError('GEMINI_API_KEY is not configured');
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  let response;
  try {
    response = await fetchFn(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: MODERATION_PROMPT }],
        },
        contents: [
          {
            role: 'user',
            parts: [{ text: `Message to moderate: ${JSON.stringify(text)}` }],
          },
        ],
        generationConfig: {
          temperature: 0,
          responseMimeType: 'application/json',
        },
      }),
    });
  } catch (err) {
    throw new ModerationUnavailableError(`Gemini request failed: ${err.message}`);
  }

  if (!response || !response.ok) {
    const status = response ? response.status : 'unknown';
    throw new ModerationUnavailableError(`Gemini API returned status ${status}`);
  }

  let data;
  try {
    data = await response.json();
  } catch {
    throw new ModerationUnavailableError('Invalid JSON from Gemini API');
  }

  const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawText) {
    const blockReason = data?.promptFeedback?.blockReason;
    if (blockReason) {
      return { allowed: false, reason: 'Message blocked by safety policy' };
    }
    throw new ModerationUnavailableError('Empty moderation response from Gemini API');
  }

  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new ModerationUnavailableError('Unparseable moderation payload from Gemini API');
  }

  if (typeof parsed.allowed !== 'boolean') {
    throw new ModerationUnavailableError('Malformed moderation decision from Gemini API');
  }

  return {
    allowed: parsed.allowed,
    reason: parsed.reason || (parsed.allowed ? undefined : 'Message rejected by moderation'),
  };
}

module.exports = {
  ModerationUnavailableError,
  moderateChatMessage,
};
