#!/usr/bin/env node
/**
 * AARL GitHub-to-signer bridge client.
 * No wallet material is read, stored or logged here.
 * The remote signer must enforce all Taskmarket and zero-cost policy checks.
 */

import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

export function validateInputs(env) {
  const operation = String(env.INPUT_OPERATION || "");
  if (!["inspect", "claim", "submit"].includes(operation)) {
    throw new Error("invalid_operation");
  }
  const taskId = String(env.INPUT_TASK_ID || "").trim();
  if (!/^[A-Za-z0-9:_-]{1,160}$/.test(taskId)) {
    throw new Error("invalid_task_id");
  }
  const signerUrl = String(env.AARL_SIGNER_URL || "").trim();
  if (!signerUrl) throw new Error("signer_not_configured");
  let parsed;
  try { parsed = new URL(signerUrl); } catch { throw new Error("invalid_signer_url"); }
  if (parsed.protocol !== "https:" || parsed.username || parsed.password || parsed.search || parsed.hash) {
    throw new Error("signer_url_must_be_clean_https");
  }
  const audience = String(env.AARL_SIGNER_AUDIENCE || "").trim();
  if (!audience) throw new Error("signer_audience_not_configured");
  if (env.GITHUB_REPOSITORY !== "manish91082-coder/aarl-revenue-scout") {
    throw new Error("unexpected_repository");
  }
  if (env.GITHUB_REF !== "refs/heads/main" || env.GITHUB_EVENT_NAME !== "workflow_dispatch") {
    throw new Error("unexpected_workflow_context");
  }
  if (!String(env.GITHUB_RUN_ID || "") || !String(env.GITHUB_SHA || "")) {
    throw new Error("missing_github_run_identity");
  }
  if (!env.ACTIONS_ID_TOKEN_REQUEST_URL || !env.ACTIONS_ID_TOKEN_REQUEST_TOKEN) {
    throw new Error("github_oidc_unavailable");
  }
  return { operation, taskId, signerUrl: parsed.origin, audience };
}

export function safeReceipt(payload) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new Error("invalid_signer_receipt");
  }
  const forbidden = /secret|private.?key|seed|mnemonic|keystore|device.?token|api.?token|signature|authorization|credential/i;
  if (Object.keys(payload).some((key) => forbidden.test(key))) {
    throw new Error("signer_receipt_contains_sensitive_field");
  }
  const allowed = ["ok", "status", "operation", "taskId", "resultCode", "message", "submissionId", "claimId", "txHash", "checkedAt"];
  const receipt = {};
  for (const key of allowed) {
    if (typeof payload[key] === "string" || typeof payload[key] === "boolean" || typeof payload[key] === "number") {
      receipt[key] = String(payload[key]).slice(0, 500);
    }
  }
  return receipt;
}

async function main(env = process.env, fetchImpl = fetch) {
  const input = validateInputs(env);
  const oidcUrl = new URL(env.ACTIONS_ID_TOKEN_REQUEST_URL);
  oidcUrl.searchParams.set("audience", input.audience);
  const tokenResponse = await fetchImpl(oidcUrl, {
    headers: { authorization: `Bearer ${env.ACTIONS_ID_TOKEN_REQUEST_TOKEN}`, accept: "application/json" },
    signal: AbortSignal.timeout(10000)
  });
  if (!tokenResponse.ok) throw new Error(`github_oidc_http_${tokenResponse.status}`);
  const tokenPayload = await tokenResponse.json();
  if (typeof tokenPayload.value !== "string" || !tokenPayload.value) throw new Error("github_oidc_token_missing");

  const body = {
    operation: input.operation,
    taskId: input.taskId,
    source: {
      repository: env.GITHUB_REPOSITORY,
      ref: env.GITHUB_REF,
      sha: env.GITHUB_SHA,
      runId: env.GITHUB_RUN_ID,
      runAttempt: env.GITHUB_RUN_ATTEMPT || "1",
      event: env.GITHUB_EVENT_NAME,
      workflowRef: env.GITHUB_WORKFLOW_REF || ""
    }
  };
  const response = await fetchImpl(new URL("/v1/execute", input.signerUrl), {
    method: "POST",
    headers: {
      authorization: `Bearer ${tokenPayload.value}`,
      "content-type": "application/json",
      accept: "application/json"
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(30000)
  });
  if (!response.ok) throw new Error(`signer_http_${response.status}`);
  const receipt = safeReceipt(await response.json());
  process.stdout.write(JSON.stringify(receipt, null, 2) + "\n");
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main().catch((error) => {
    // Deliberately log only a stable error code, never tokens or response bodies.
    process.stderr.write(`AARL_BRIDGE_BLOCKED: ${String(error?.message || "unknown_error").slice(0, 120)}\n`);
    process.exitCode = 1;
  });
}
