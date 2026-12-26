import env from '../config/env';

export async function fetchChatHistory(matchId = 'demo', limit = 50) {
  const response = await fetch(
    `${env.apiBaseUrl}/api/matches/${encodeURIComponent(matchId)}/chat?limit=${limit}`
  );
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Failed to load chat (${response.status})`);
  }
  return data.messages || [];
}

export async function sendChatMessage({ matchId = 'demo', token, text }) {
  const response = await fetch(
    `${env.apiBaseUrl}/api/matches/${encodeURIComponent(matchId)}/chat`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ text }),
    }
  );
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Failed to send message (${response.status})`);
  }
  return data.message;
}
