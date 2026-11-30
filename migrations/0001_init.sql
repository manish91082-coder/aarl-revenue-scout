PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS scan_runs (
  run_id TEXT PRIMARY KEY,
  scheduled_at TEXT NOT NULL,
  started_at TEXT NOT NULL,
  finished_at TEXT NOT NULL,
  http_status INTEGER,
  tasks_seen INTEGER NOT NULL DEFAULT 0,
  changed_count INTEGER NOT NULL DEFAULT 0,
  preliminary_count INTEGER NOT NULL DEFAULT 0,
  error TEXT,
  next_action TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_scan_runs_started_at ON scan_runs(started_at DESC);

CREATE TABLE IF NOT EXISTS task_state (
  task_id TEXT PRIMARY KEY,
  reference_code TEXT,
  title TEXT NOT NULL,
  chain_id INTEGER NOT NULL,
  mode TEXT,
  status TEXT,
  reward_raw TEXT,
  net_reward_raw TEXT,
  submission_count INTEGER,
  stake_required INTEGER NOT NULL DEFAULT 0,
  stake_bps INTEGER NOT NULL DEFAULT 0,
  platform_fee_bps INTEGER NOT NULL DEFAULT 0,
  expiry_time TEXT,
  escrow_tx_hash TEXT,
  preliminary INTEGER NOT NULL DEFAULT 0,
  exclusion_flags TEXT NOT NULL DEFAULT '[]',
  verification_gaps TEXT NOT NULL DEFAULT '[]',
  description TEXT,
  raw_meta TEXT,
  stable_fingerprint TEXT NOT NULL,
  first_seen_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL,
  last_changed_at TEXT NOT NULL,
  last_run_id TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_task_state_preliminary ON task_state(preliminary, last_seen_at DESC);
CREATE INDEX IF NOT EXISTS idx_task_state_status_expiry ON task_state(status, expiry_time);

CREATE TABLE IF NOT EXISTS loop_state (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  enabled INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'idle',
  lease_token TEXT,
  lease_until TEXT,
  next_run_at TEXT,
  last_run_id TEXT,
  last_scheduled_at TEXT,
  last_started_at TEXT,
  last_finished_at TEXT,
  last_http_status INTEGER,
  tasks_seen INTEGER NOT NULL DEFAULT 0,
  changed_count INTEGER NOT NULL DEFAULT 0,
  preliminary_count INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  next_action TEXT NOT NULL DEFAULT 'SCAN_TASKMARKET_BASE',
  cycle_count INTEGER NOT NULL DEFAULT 0,
  version TEXT NOT NULL
);
INSERT OR IGNORE INTO loop_state (id, enabled, status, next_run_at, next_action, version)
VALUES (1, 1, 'idle', '2000-01-01T00:00:00.000Z', 'SCAN_TASKMARKET_BASE', 'aarl-revenue-scout-1.2.0');

CREATE TABLE IF NOT EXISTS agent_cycles (
  cycle_id TEXT PRIMARY KEY,
  scheduled_at TEXT NOT NULL,
  started_at TEXT NOT NULL,
  finished_at TEXT NOT NULL,
  scan_run_id TEXT,
  status TEXT NOT NULL,
  tasks_seen INTEGER NOT NULL DEFAULT 0,
  changed_count INTEGER NOT NULL DEFAULT 0,
  preliminary_count INTEGER NOT NULL DEFAULT 0,
  next_action TEXT,
  result_json TEXT
);
CREATE INDEX IF NOT EXISTS idx_agent_cycles_finished_at ON agent_cycles(finished_at DESC);
