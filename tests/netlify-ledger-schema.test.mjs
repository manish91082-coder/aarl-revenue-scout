import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const migration = readFileSync(
  new URL("../netlify/database/migrations/0001_aarl_execution_ledger.sql", import.meta.url),
  "utf8"
);

test("ledger migration creates the three required evidence tables", () => {
  assert.match(migration, /CREATE TABLE IF NOT EXISTS aarl_tasks/);
  assert.match(migration, /CREATE TABLE IF NOT EXISTS aarl_execution_attempts/);
  assert.match(migration, /CREATE TABLE IF NOT EXISTS aarl_payment_evidence/);
});

test("execution attempts enforce unique idempotency keys", () => {
  assert.match(migration, /idempotency_key TEXT NOT NULL UNIQUE/);
  assert.match(migration, /request_sha256 CHAR\\(64\\) NOT NULL/);
});

test("payment evidence is independently addressable and replay-resistant", () => {
  assert.match(migration, /UNIQUE \\(chain_id, transaction_hash\\)/);
  assert.match(migration, /evidence_sha256 CHAR\\(64\\) NOT NULL UNIQUE/);
});

test("schema contains no wallet secret or credential columns", () => {
  const sqlOnly = migration.replace(/^\\s*--.*$/gm, "");
  const forbidden = /private[_ ]?key|seed[_ ]?phrase|mnemonic|keystore|api[_ ]?token|session[_ ]?cookie/i;
  assert.equal(forbidden.test(sqlOnly), false);
});
