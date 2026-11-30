-- AARL execution ledger v1.
-- Stores task metadata, idempotency keys, and sanitized receipts only.
-- Never store private keys, seed phrases, keystores, API tokens, or signing material here.

CREATE TABLE IF NOT EXISTS aarl_tasks (
  task_id TEXT PRIMARY KEY,
  marketplace TEXT NOT NULL,
  network TEXT NOT NULL DEFAULT 'base',
  chain_id BIGINT NOT NULL DEFAULT 8453,
  asset_symbol TEXT NOT NULL DEFAULT 'USDC',
  task_url TEXT,
  terms_sha256 CHAR(64),
  status TEXT NOT NULL DEFAULT 'DISCOVERED'
    CHECK (status IN ('DISCOVERED','VERIFIED','CLAIMED','SUBMITTED','PAID','REJECTED','EXPIRED')),
  discovered_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS aarl_execution_attempts (
  attempt_id TEXT PRIMARY KEY,
  task_id TEXT NOT NULL REFERENCES aarl_tasks(task_id),
  operation TEXT NOT NULL
    CHECK (operation IN ('INSPECT','CLAIM','SUBMIT')),
  idempotency_key TEXT NOT NULL UNIQUE,
  request_sha256 CHAR(64) NOT NULL,
  status TEXT NOT NULL
    CHECK (status IN ('RECEIVED','AUTHORIZED','RUNNING','SUCCEEDED','FAILED','DENIED')),
  policy_version TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  result_code TEXT,
  sanitized_receipt JSONB
);

CREATE INDEX IF NOT EXISTS aarl_execution_attempts_task_created_idx
  ON aarl_execution_attempts (task_id, created_at DESC);

CREATE TABLE IF NOT EXISTS aarl_payment_evidence (
  evidence_id TEXT PRIMARY KEY,
  task_id TEXT NOT NULL REFERENCES aarl_tasks(task_id),
  attempt_id TEXT REFERENCES aarl_execution_attempts(attempt_id),
  chain_id BIGINT NOT NULL,
  asset_contract TEXT NOT NULL,
  amount_atomic NUMERIC(78,0) NOT NULL CHECK (amount_atomic > 0),
  transaction_hash TEXT NOT NULL,
  recipient_public_address TEXT NOT NULL,
  block_number BIGINT,
  verified_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  evidence_sha256 CHAR(64) NOT NULL UNIQUE,
  UNIQUE (chain_id, transaction_hash)
);

CREATE INDEX IF NOT EXISTS aarl_payment_evidence_task_verified_idx
  ON aarl_payment_evidence (task_id, verified_at DESC);
