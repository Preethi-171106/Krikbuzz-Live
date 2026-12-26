import env from '../config/env';

/**
 * Fetch backend service health from GET /api/health.
 * @returns {Promise<{ status: string }>}
 */
export async function fetchHealth() {
  const response = await fetch(`${env.apiBaseUrl}/api/health`);
  if (!response.ok) {
    throw new Error(`Health check failed with status ${response.status}`);
  }
  return response.json();
}
