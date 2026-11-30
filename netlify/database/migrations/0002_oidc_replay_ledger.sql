-- One-time GitHub OIDC token replay ledger.
-- Store only SHA-256(JTI), never the raw OIDC JWT or raw JTI.
CREATE TABLE IF NOT EXISTS aarl_oidc_replay (
  jti_sha256 CHAR(64) PRIMARY KEY,
  run_id TEXT NOT NULL,
  run_attempt TEXT NOT NULL,
  token_expires_at TIMESTAMPTZ NOT NULL,
  reserved_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (jti_sha256 ~ '^[a-f0-9]{64}$')
);

CREATE INDEX IF NOT EXISTS aarl_oidc_replay_expiry_idx
  ON aarl_oidc_replay (token_expires_at);

CREATE OR REPLACE FUNCTION aarl_reserve_oidc_jti(
  p_jti_sha256 CHAR(64),
  p_run_id TEXT,
  p_run_attempt TEXT,
  p_token_expires_at TIMESTAMPTZ
) RETURNS BOOLEAN
LANGUAGE plpgsql
AS $$
DECLARE
  inserted_hash CHAR(64);
BEGIN
  IF p_jti_sha256 !~ '^[a-f0-9]{64}$'
     OR p_run_id !~ '^[0-9]+$'
     OR p_run_attempt !~ '^[0-9]+$'
     OR p_token_expires_at <= NOW()
     OR p_token_expires_at > NOW() + INTERVAL '15 minutes' THEN
    RETURN FALSE;
  END IF;

  INSERT INTO aarl_oidc_replay (
    jti_sha256, run_id, run_attempt, token_expires_at
  )
  VALUES (
    p_jti_sha256, p_run_id, p_run_attempt, p_token_expires_at
  )
  ON CONFLICT (jti_sha256) DO NOTHING
  RETURNING jti_sha256 INTO inserted_hash;

  RETURN inserted_hash IS NOT NULL;
END;
$$;
