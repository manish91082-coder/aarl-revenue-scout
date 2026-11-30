PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS external_source_state (
  source TEXT PRIMARY KEY,
  status TEXT NOT NULL,
  last_run_at TEXT,
  items_seen INTEGER NOT NULL DEFAULT 0,
  preliminary_count INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  next_action TEXT,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS external_task_state (
  source TEXT NOT NULL,
  task_id TEXT NOT NULL,
  slug TEXT,
  title TEXT NOT NULL,
  status TEXT,
  agent_access TEXT,
  payout_currency TEXT,
  payout_amount TEXT,
  deadline_at TEXT,
  preliminary INTEGER NOT NULL DEFAULT 0,
  exclusion_flags TEXT NOT NULL DEFAULT '[]',
  verification_gaps TEXT NOT NULL DEFAULT '[]',
  public_json TEXT NOT NULL,
  stable_fingerprint TEXT NOT NULL,
  first_seen_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL,
  last_changed_at TEXT NOT NULL,
  PRIMARY KEY (source, task_id)
);
CREATE INDEX IF NOT EXISTS idx_external_tasks_preliminary ON external_task_state(source, preliminary, last_seen_at DESC);
CREATE INDEX IF NOT EXISTS idx_external_tasks_deadline ON external_task_state(source, deadline_at);
