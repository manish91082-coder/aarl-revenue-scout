import { createHash, createPublicKey, verify as verifySignature } from "node:crypto";

const ISSUER = "https://token.actions.githubusercontent.com";
const JWKS_URL = "https://token.actions.githubusercontent.com/.well-known/jwks";
const EXPECTED_REPOSITORY = "manish91082-coder/aarl-revenue-scout";
const EXPECTED_REF = "refs/heads/main";
const EXPECTED_WORKFLOW = "AARL remote execution bridge";
const EXPECTED_WORKFLOW_REF = `${EXPECTED_REPOSITORY}/.github/workflows/remote-execution-bridge.yml@${EXPECTED_REF}`;

let jwksCache = { expiresAt: 0, keys: [] };

function decodePart(part) {
  return JSON.parse(Buffer.from(part, "base64url").toString("utf8"));
}

function audMatches(aud, expected) {
  return Array.isArray(aud) ? aud.includes(expected) : aud === expected;
}

async function loadJwks(fetchImpl, now) {
  if (jwksCache.expiresAt > now && jwksCache.keys.length) return jwksCache.keys;
  const response = await fetchImpl(JWKS_URL, {
    headers: { accept: "application/json" },
    signal: AbortSignal.timeout(8000)
  });
  if (!response.ok) throw new Error("oidc_jwks_unavailable");
  const body = await response.json();
  if (!Array.isArray(body.keys) || body.keys.length === 0) throw new Error("oidc_jwks_invalid");
  jwksCache = { keys: body.keys, expiresAt: now + 5 * 60 * 1000 };
  return jwksCache.keys;
}

/**
 * Verifies GitHub Actions OIDC identity. This function does not authorize
 * Taskmarket actions, sign transactions, or prove replay protection.
 */
export async function verifyGitHubActionsToken(token, {
  audience,
  fetchImpl = fetch,
  nowMs = Date.now()
} = {}) {
  if (typeof token !== "string" || token.length < 20 || token.length > 12000) {
    throw new Error("oidc_token_invalid");
  }
  if (typeof audience !== "string" || !audience.trim()) {
    throw new Error("oidc_audience_not_configured");
  }

  const parts = token.split(".");
  if (parts.length !== 3) throw new Error("oidc_jwt_malformed");

  const header = decodePart(parts[0]);
  const claims = decodePart(parts[1]);
  if (header.alg !== "RS256" || typeof header.kid !== "string") {
    throw new Error("oidc_algorithm_or_kid_rejected");
  }

  const now = Math.floor(nowMs / 1000);
  if (claims.iss !== ISSUER) throw new Error("oidc_issuer_rejected");
  if (!audMatches(claims.aud, audience)) throw new Error("oidc_audience_rejected");
  if (claims.sub !== `repo:${EXPECTED_REPOSITORY}:ref:${EXPECTED_REF}`) {
    throw new Error("oidc_subject_rejected");
  }
  if (claims.repository !== EXPECTED_REPOSITORY ||
      claims.ref !== EXPECTED_REF ||
      claims.event_name !== "workflow_dispatch" ||
      claims.workflow !== EXPECTED_WORKFLOW ||
      claims.workflow_ref !== EXPECTED_WORKFLOW_REF) {
    throw new Error("oidc_workflow_scope_rejected");
  }
  if (!/^\\d+$/.test(String(claims.run_id || "")) ||
      !/^\\d+$/.test(String(claims.run_attempt || "")) ||
      typeof claims.jti !== "string" || claims.jti.length < 8) {
    throw new Error("oidc_run_identity_missing");
  }
  if (!Number.isInteger(claims.exp) || !Number.isInteger(claims.iat) ||
      claims.exp <= now || claims.iat > now + 60 ||
      (Number.isInteger(claims.nbf) && claims.nbf > now + 60) ||
      claims.exp - claims.iat > 15 * 60) {
    throw new Error("oidc_token_time_invalid");
  }

  const keys = await loadJwks(fetchImpl, nowMs);
  const jwk = keys.find((key) => key.kid === header.kid && key.kty === "RSA" && key.use === "sig");
  if (!jwk) throw new Error("oidc_signing_key_unknown");

  const signingInput = Buffer.from(`${parts[0]}.${parts[1]}`);
  const signature = Buffer.from(parts[2], "base64url");
  const publicKey = createPublicKey({ key: jwk, format: "jwk" });
  if (!verifySignature("RSA-SHA256", signingInput, publicKey, signature)) {
    throw new Error("oidc_signature_invalid");
  }

  return Object.freeze({
    issuer: claims.iss,
    audience,
    repository: claims.repository,
    ref: claims.ref,
    event: claims.event_name,
    workflow: claims.workflow,
    workflowRef: claims.workflow_ref,
    runId: String(claims.run_id),
    runAttempt: String(claims.run_attempt),
    tokenIdSha256: createHash("sha256").update(claims.jti).digest("hex")
  });
}

export function resetJwksCacheForTests() {
  jwksCache = { expiresAt: 0, keys: [] };
}
