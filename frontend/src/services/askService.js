import env from '../config/env';

export async function askMatchQuestion({ matchId = 'demo', token, question }) {
  const response = await fetch(
    `${env.apiBaseUrl}/api/matches/${encodeURIComponent(matchId)}/ask`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ question }),
    }
  );

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Failed to ask match (${response.status})`);
  }
  return data.answer;
}
