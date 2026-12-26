const fs = require('fs');
const path = require('path');
const bcrypt = require('bcrypt');
const { pool } = require('../config/db');
const env = require('../config/env');

const BCRYPT_SALT_ROUNDS = 10;

/**
 * Initialize database tables safely using IF NOT EXISTS.
 * Never drops or overwrites existing data.
 */
async function initSchema() {
  const schemaPath = path.join(__dirname, 'schema.sql');
  const sql = fs.readFileSync(schemaPath, 'utf8');
  await pool.query(sql);
}

/**
 * Seed an initial ADMIN user from environment variables if configured
 * and not already present in the database.
 */
async function initAdminUser() {
  const email = env.admin.email.trim().toLowerCase();
  const password = env.admin.password;
  const name = env.admin.name.trim() || 'Krikbuzz Admin';

  if (!email || !password) {
    return;
  }

  const existing = await pool.query('SELECT id, role FROM users WHERE email = $1', [email]);
  if (existing.rowCount > 0) {
    return;
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);
  await pool.query(
    `INSERT INTO users (name, email, password_hash, role)
     VALUES ($1, $2, $3, 'ADMIN')
     ON CONFLICT (email) DO NOTHING`,
    [name, email, passwordHash]
  );
  console.log(`[DB] Initialized ADMIN account for ${email}`);
}

/**
 * Initialize the permanent demo match safely if it does not already exist.
 */
async function initDemoMatch() {
  await pool.query(
    `INSERT INTO matches (id, title, team_a, team_b, format, overs_limit, status, current_innings)
     VALUES ('demo', 'India vs Australia — Live T20', 'India', 'Australia', 'T20', 20, 'LIVE', 1)
     ON CONFLICT (id) DO NOTHING`
  );

  await pool.query(
    `INSERT INTO innings (match_id, innings_number, batting_team, bowling_team)
     VALUES ('demo', 1, 'India', 'Australia')
     ON CONFLICT (match_id, innings_number) DO NOTHING`
  );
}

/**
 * Run all safe database initialization steps.
 */
async function initializeDatabase() {
  await initSchema();
  await initAdminUser();
  await initDemoMatch();
}

module.exports = {
  initSchema,
  initAdminUser,
  initDemoMatch,
  initializeDatabase,
};
