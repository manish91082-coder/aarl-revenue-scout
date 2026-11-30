import test from "node:test";
import assert from "node:assert/strict";
import { validateInputs, safeReceipt } from "../scripts/remote-execution-bridge.mjs";

const base = {
  INPUT_OPERATION: "inspect",
  INPUT_TASK_ID: "0x" + "a".repeat(64),
  AARL_SIGNER_URL: "https://signer.example",
  AARL_SIGNER_AUDIENCE: "https://signer.example",
  GITHUB_REPOSITORY: "manish91082-coder/aarl-revenue-scout",
  GITHUB_REF: "refs/heads/main",
  GITHUB_EVENT_NAME: "workflow_dispatch",
  GITHUB_RUN_ID: "123",
  GITHUB_SHA: "abc123",
  ACTIONS_ID_TOKEN_REQUEST_URL: "https://token.actions.githubusercontent.com/id",
  ACTIONS_ID_TOKEN_REQUEST_TOKEN: "ephemeral"
};

test("accepts a correctly scoped bridge request", () => {
  const result = validateInputs(base);
  assert.equal(result.operation, "inspect");
  assert.equal(result.taskId, base.INPUT_TASK_ID);
  assert.equal(result.signerUrl, "https://signer.example");
});

test("fails closed when signer endpoint is absent", () => {
  assert.throws(() => validateInputs({ ...base, AARL_SIGNER_URL: "" }), /signer_not_configured/);
});

test("rejects non-HTTPS signer endpoints", () => {
  assert.throws(() => validateInputs({ ...base, AARL_SIGNER_URL: "http://signer.example" }), /clean_https/);
});

test("rejects unapproved operations and malformed task ids", () => {
  assert.throws(() => validateInputs({ ...base, INPUT_OPERATION: "withdraw" }), /invalid_operation/);
  assert.throws(() => validateInputs({ ...base, INPUT_TASK_ID: "../../wallet" }), /invalid_task_id/);
});

test("rejects any non-main or non-manual execution context", () => {
  assert.throws(() => validateInputs({ ...base, GITHUB_REF: "refs/heads/feature" }), /unexpected_workflow_context/);
  assert.throws(() => validateInputs({ ...base, GITHUB_EVENT_NAME: "push" }), /unexpected_workflow_context/);
});

test("receipt is allowlisted and sensitive fields are rejected", () => {
  assert.deepEqual(safeReceipt({ ok: true, status: "inspected", taskId: "abc", txHash: "0x1", ignored: "x" }), {
    ok: "true", status: "inspected", taskId: "abc", txHash: "0x1"
  });
  assert.throws(() => safeReceipt({ status: "ok", privateKey: "secret" }), /sensitive_field/);
});
