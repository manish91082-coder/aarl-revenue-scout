import test from "node:test";
import assert from "node:assert/strict";
import { createSign, generateKeyPairSync } from "node:crypto";
import { verifyGitHubActionsToken, resetJwksCacheForTests } from "../netlify/lib/github-oidc.mjs";

const audience = "https://aarl-signer.example";
const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const jwk = publicKey.export({ format: "jwk" });
const now = 1_800_000_000;
const claims = {
  iss: "https://token.actions.githubusercontent.com",
  aud: audience,
  sub: "repo:manish91082-coder/aarl-revenue-scout:ref:refs/heads/main",
  repository: "manish91082-coder/aarl-revenue-scout",
  ref: "refs/heads/main",
  event_name: "workflow_dispatch",
  workflow: "AARL remote execution bridge",
  workflow_ref: "manish91082-coder/aarl-revenue-scout/.github/workflows/remote-execution-bridge.yml@refs/heads/main",
  run_id: "123456",
  run_attempt: "1",
  jti: "unique-test-token-id-123456",
  iat: now - 10,
  exp: now + 300
};

function token(overrides = {}, signer = privateKey) {
  const header = Buffer.from(JSON.stringify({ alg: "RS256", typ: "JWT", kid: "test-key" })).toString("base64url");
  const payload = Buffer.from(JSON.stringify({ ...claims, ...overrides })).toString("base64url");
  const input = `${header}.${payload}`;
  const sign = createSign("RSA-SHA256");
  sign.update(input);
  sign.end();
  return `${input}.${sign.sign(signer).toString("base64url")}`;
}

function fetchJwks() {
  return async () => new Response(JSON.stringify({ keys: [{ ...jwk, kid: "test-key", use: "sig", alg: "RS256" }] }), {
    status: 200, headers: { "content-type": "application/json" }
  });
}

test("accepts correctly scoped GitHub Actions OIDC token", async () => {
  resetJwksCacheForTests();
  const result = await verifyGitHubActionsToken(token(), { audience, fetchImpl: fetchJwks(), nowMs: now * 1000 });
  assert.equal(result.repository, claims.repository);
  assert.equal(result.runId, "123456");
  assert.equal(result.event, "workflow_dispatch");
  assert.match(result.tokenIdSha256, /^[a-f0-9]{64}$/);
});

test("rejects wrong repository, ref, event, workflow and audience", async () => {
  for (const bad of [
    { repository: "attacker/repo" },
    { ref: "refs/heads/feature" },
    { event_name: "push" },
    { workflow: "Other workflow" },
    { aud: "wrong-audience" }
  ]) {
    resetJwksCacheForTests();
    await assert.rejects(
      verifyGitHubActionsToken(token(bad), { audience, fetchImpl: fetchJwks(), nowMs: now * 1000 })
    );
  }
});

test("rejects expired tokens and missing replay identity", async () => {
  resetJwksCacheForTests();
  await assert.rejects(verifyGitHubActionsToken(token({ exp: now - 1 }), {
    audience, fetchImpl: fetchJwks(), nowMs: now * 1000
  }), /oidc_token_time_invalid/);
  await assert.rejects(verifyGitHubActionsToken(token({ jti: undefined }), {
    audience, fetchImpl: fetchJwks(), nowMs: now * 1000
  }), /oidc_run_identity_missing/);
});

test("rejects signature tampering", async () => {
  resetJwksCacheForTests();
  const forged = token({}, generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey);
  await assert.rejects(verifyGitHubActionsToken(forged, {
    audience, fetchImpl: fetchJwks(), nowMs: now * 1000
  }), /oidc_signature_invalid/);
});

test("fails closed if audience or signing keys are unavailable", async () => {
  await assert.rejects(verifyGitHubActionsToken(token(), { audience: "", nowMs: now * 1000 }), /audience_not_configured/);
  resetJwksCacheForTests();
  await assert.rejects(verifyGitHubActionsToken(token(), {
    audience, fetchImpl: async () => new Response("unavailable", { status: 503 }), nowMs: now * 1000
  }), /oidc_jwks_unavailable/);
});
