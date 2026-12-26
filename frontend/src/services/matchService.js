import env from '../config/env';

export async function fetchMatch(matchId = 'demo') {
  const response = await fetch(`${env.apiBaseUrl}/api/matches/${encodeURIComponent(matchId)}`);
  if (!response.ok) {
    throw new Error(`Failed to fetch match (${response.status})`);
  }
  return response.json();
}
