-- Run once in the Cloudflare D1 console (or: npx wrangler d1 execute eremh --remote --file=schema.sql).
CREATE TABLE IF NOT EXISTS moderations (
  case_id        TEXT PRIMARY KEY,
  roblox_id      TEXT NOT NULL,
  roblox_name    TEXT NOT NULL,
  punishment     TEXT NOT NULL,          -- warning | kick | ban
  warning_number INTEGER,
  reason         TEXT NOT NULL,
  moderator_id   TEXT NOT NULL,
  moderator_name TEXT NOT NULL,
  created_at     INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_mod_created ON moderations (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_mod_roblox  ON moderations (roblox_id);

CREATE TABLE IF NOT EXISTS sessions (
  id          INTEGER PRIMARY KEY,
  kind        TEXT NOT NULL,             -- normal | snowball
  host_id     TEXT NOT NULL,
  host_name   TEXT NOT NULL,
  started_at  INTEGER NOT NULL,
  ended_at    INTEGER NOT NULL,
  max_players INTEGER NOT NULL,
  moderators  INTEGER NOT NULL,
  warns       INTEGER NOT NULL,
  kicks       INTEGER NOT NULL,
  bans        INTEGER NOT NULL,
  notes       TEXT
);
CREATE INDEX IF NOT EXISTS idx_sessions_started ON sessions (started_at DESC);

CREATE TABLE IF NOT EXISTS balances (
  user_id    TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  wallet     INTEGER NOT NULL,
  bank       INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_balances_total ON balances ((wallet + bank) DESC);
