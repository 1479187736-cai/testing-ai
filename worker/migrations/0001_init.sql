-- 兑换码 / 授权 / 答题记录 / 限流
-- Cloudflare D1 (SQLite)

CREATE TABLE IF NOT EXISTS codes (
  id TEXT PRIMARY KEY,
  code_hash TEXT NOT NULL UNIQUE,
  code_hint TEXT NOT NULL,
  order_no TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  max_runs INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  note TEXT
);

CREATE TABLE IF NOT EXISTS tokens (
  token_hash TEXT PRIMARY KEY,
  code_id TEXT NOT NULL REFERENCES codes(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  last_seen INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS runs (
  id TEXT PRIMARY KEY,
  code_id TEXT NOT NULL REFERENCES codes(id) ON DELETE CASCADE,
  status TEXT NOT NULL,
  question_index INTEGER NOT NULL DEFAULT 0,
  answers TEXT NOT NULL DEFAULT '[]',
  result TEXT,
  version TEXT,
  started_at INTEGER NOT NULL,
  completed_at INTEGER
);

CREATE INDEX IF NOT EXISTS idx_tokens_code ON tokens(code_id);
CREATE INDEX IF NOT EXISTS idx_runs_code ON runs(code_id, status);
CREATE UNIQUE INDEX IF NOT EXISTS idx_runs_active ON runs(code_id) WHERE status = 'active';

CREATE TABLE IF NOT EXISTS rate_limits (
  key TEXT PRIMARY KEY,
  window_start INTEGER NOT NULL,
  count INTEGER NOT NULL
);
