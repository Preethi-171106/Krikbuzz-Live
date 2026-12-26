import env from '../config/env';

export async function controlSimulator({ matchId = 'demo', token, action }) {
  const response = await fetch(
    `${env.apiBaseUrl}/api/matches/${encodeURIComponent(matchId)}/simulate`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ action }),
    }
  );

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Simulator action '${action}' failed (${response.status})`);
  }
  return data;
}
