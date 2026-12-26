-- Krikbuzz Live Database Schema
-- Safe idempotent table definitions (Milestone 1 + Milestone 2)

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(255) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role VARCHAR(20) NOT NULL DEFAULT 'FAN' CHECK (role IN ('FAN', 'ADMIN')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS matches (
  id VARCHAR(64) PRIMARY KEY,
  title VARCHAR(150) NOT NULL,
  team_a VARCHAR(80) NOT NULL,
  team_b VARCHAR(80) NOT NULL,
  format VARCHAR(20) NOT NULL DEFAULT 'T20',
  overs_limit INTEGER NOT NULL DEFAULT 20 CHECK (overs_limit > 0),
  status VARCHAR(30) NOT NULL DEFAULT 'LIVE' CHECK (status IN ('SCHEDULED', 'LIVE', 'INNINGS_BREAK', 'COMPLETED')),
  current_innings INTEGER NOT NULL DEFAULT 1 CHECK (current_innings IN (1, 2)),
  result_text VARCHAR(200),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS innings (
  id SERIAL PRIMARY KEY,
  match_id VARCHAR(64) NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  innings_number INTEGER NOT NULL CHECK (innings_number IN (1, 2)),
  batting_team VARCHAR(80) NOT NULL,
  bowling_team VARCHAR(80) NOT NULL,
  target_runs INTEGER,
  is_completed BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (match_id, innings_number)
);

CREATE TABLE IF NOT EXISTS balls (
  id SERIAL PRIMARY KEY,
  match_id VARCHAR(64) NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  innings INTEGER NOT NULL CHECK (innings IN (1, 2)),
  seq INTEGER NOT NULL CHECK (seq > 0),
  over_number INTEGER NOT NULL CHECK (over_number >= 0),
  ball_number INTEGER NOT NULL CHECK (ball_number >= 0),
  batter VARCHAR(100) NOT NULL,
  bowler VARCHAR(100) NOT NULL,
  runs_batter INTEGER NOT NULL DEFAULT 0 CHECK (runs_batter >= 0),
  extras INTEGER NOT NULL DEFAULT 0 CHECK (extras >= 0),
  total_runs INTEGER NOT NULL DEFAULT 0 CHECK (total_runs >= 0),
  wicket BOOLEAN NOT NULL DEFAULT FALSE,
  dismissal_type VARCHAR(40),
  is_legal BOOLEAN NOT NULL DEFAULT TRUE,
  commentary TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (match_id, seq)
);

CREATE INDEX IF NOT EXISTS idx_balls_match_seq ON balls (match_id, seq);

CREATE TABLE IF NOT EXISTS predictions (
  id SERIAL PRIMARY KEY,
  match_id VARCHAR(64) NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  innings INTEGER NOT NULL CHECK (innings IN (1, 2)),
  over_number INTEGER NOT NULL CHECK (over_number >= 0),
  bucket VARCHAR(10) NOT NULL CHECK (bucket IN ('0-5', '6-10', '11+')),
  points INTEGER CHECK (points IS NULL OR points IN (0, 3, 10)),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (match_id, user_id, innings, over_number)
);

CREATE INDEX IF NOT EXISTS idx_predictions_match_innings_over
  ON predictions (match_id, innings, over_number);

CREATE TABLE IF NOT EXISTS chat_messages (
  id SERIAL PRIMARY KEY,
  match_id VARCHAR(64) NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  message TEXT NOT NULL,
  moderation_status VARCHAR(20) NOT NULL DEFAULT 'APPROVED' CHECK (moderation_status IN ('APPROVED', 'REJECTED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_chat_messages_match_created
  ON chat_messages (match_id, created_at DESC, id DESC);
