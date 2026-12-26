const { Pool } = require('pg');
const env = require('./env');

const poolConfig = env.databaseUrl
  ? {
      connectionString: env.databaseUrl,
      ssl: env.nodeEnv === 'production' ? { rejectUnauthorized: false } : false,
    }
  : {
      host: env.pg.host,
      port: env.pg.port,
      database: env.pg.database,
      user: env.pg.user,
      password: env.pg.password,
    };

const pool = new Pool(poolConfig);

pool.on('error', (err) => {
  console.error('Unexpected PostgreSQL pool error:', err.message);
});

/**
 * Verify PostgreSQL connectivity by running a lightweight query.
 * @returns {Promise<{ connected: boolean, timestamp?: string, error?: string }>}
 */
async function testConnection() {
  try {
    const result = await pool.query('SELECT NOW() AS now');
    return {
      connected: true,
      timestamp: result.rows[0].now,
    };
  } catch (err) {
    return {
      connected: false,
      error: err.message,
    };
  }
}

module.exports = {
  pool,
  testConnection,
};
