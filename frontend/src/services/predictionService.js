import env from '../config/env';

export async function submitMatchPrediction({ matchId = 'demo', token, innings, over, bucket }) {
  const response = await fetch(`${env.apiBaseUrl}/api/matches/${encodeURIComponent(matchId)}/predictions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ innings, over, bucket }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Prediction failed (${response.status})`);
  }
  return data.prediction;
}

export async function fetchMyPredictions(matchId = 'demo', token) {
  const response = await fetch(
    `${env.apiBaseUrl}/api/matches/${encodeURIComponent(matchId)}/predictions/me`,
    {
      headers: { Authorization: `Bearer ${token}` },
    }
  );
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Failed to load predictions (${response.status})`);
  }
  return data.predictions || [];
}

export async function fetchLeaderboard(matchId = 'demo') {
  const response = await fetch(
    `${env.apiBaseUrl}/api/matches/${encodeURIComponent(matchId)}/leaderboard`
  );
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Failed to load leaderboard (${response.status})`);
  }
  return data.leaderboard || [];
}
