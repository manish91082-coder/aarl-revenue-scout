import { parse as parseLossless } from "lossless-json";
import canonicalize from "canonicalize";

const DOMAIN = "AARL-EVIDENCE-ATTESTATION-V1\n";
const SHA256_HEX = /^[a-f0-9]{64}$/i;
const BASE64URL = /^[A-Za-z0-9_-]+$/;
const EVM_ADDRESS = /^0x[0-9a-fA-F]{40}$/;
const TX_HASH = /^0x[0-9a-fA-F]{64}$/;
const BASE_USDC = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";

function fail(code) {
  return { ok: false, code };
}

function decodeBase64Url(value, expectedBytes) {
  if (typeof value !== "string" || !BASE64URL.test(value)) return null;
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  try {
    const bytes = Uint8Array.from(atob(normalized + "=".repeat((4 - normalized.length % 4) % 4)), c => c.charCodeAt(0));
    return bytes.length === expectedBytes ? bytes : null;
  } catch {
    return null;
  }
}

function parseStrictJson(input, maxBytes) {
  let raw;
  if (typeof input === "string") {
    raw = input;
  } else if (input instanceof Uint8Array || input instanceof ArrayBuffer) {
    const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
    if (bytes.byteLength > maxBytes) throw new Error("payload_too_large");
    raw = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } else {
    throw new Error("invalid_json_input");
  }
  if (raw.length === 0) throw new Error("invalid_json_input");
  const bytes = new TextEncoder().encode(raw);
  if (bytes.byteLength > maxBytes) throw new Error("payload_too_large");
  // Reject unpaired UTF-16 surrogates when the caller supplied a JS string.
  for (let i = 0; i < raw.length; i++) {
    const c = raw.charCodeAt(i);
    if (c >= 0xd800 && c <= 0xdbff) {
      const next = raw.charCodeAt(i + 1);
      if (!(next >= 0xdc00 && next <= 0xdfff)) throw new Error("invalid_unicode");
      i++;
    } else if (c >= 0xdc00 && c <= 0xdfff) {
      throw new Error("invalid_unicode");
    }
  }
  return parseLossless(raw, undefined, {
    parseNumber: (literal) => {
      const number = Number(literal);
      if (!Number.isFinite(number)) throw new Error("non_finite_number");
      if (Number.isInteger(number) && !Number.isSafeInteger(number)) throw new Error("unsafe_integer_number");
      return number;
    }
  });
}

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function requiredString(value, max = 512) {
  return typeof value === "string" && value.length > 0 && value.length <= max;
}

function validTimestamp(value) {
  return requiredString(value, 64) && Number.isFinite(Date.parse(value));
}

function validHash(value) {
  return typeof value === "string" && SHA256_HEX.test(value);
}

function validatePayload(payload, nowMs, maxAgeMs, maxFutureSkewMs) {
  if (!isRecord(payload) || payload.schema !== "AARL-EVIDENCE-ATTESTATION-V1") return "schema_invalid";
  for (const field of ["attestationId", "nonce", "source", "listingId", "verifierId", "verifierVersion", "policyVersion", "escrowRegistryVersion"]) {
    if (!requiredString(payload[field])) return "required_field_invalid:" + field;
  }
  for (const field of ["rawEvidenceSha256", "normalizedFactsSha256", "termsSha256", "policySha256"]) {
    if (!validHash(payload[field])) return "digest_invalid:" + field;
  }
  if (!validTimestamp(payload.issuedAt) || !validTimestamp(payload.expiresAt)) return "timestamp_invalid";
  const issued = Date.parse(payload.issuedAt);
  const expires = Date.parse(payload.expiresAt);
  if (issued > nowMs + maxFutureSkewMs) return "attestation_from_future";
  if (nowMs - issued > maxAgeMs) return "attestation_stale";
  if (expires <= nowMs || expires <= issued) return "attestation_expired_or_invalid";
  if (expires - issued > maxAgeMs) return "attestation_lifetime_too_long";
  if (!isRecord(payload.subject) || !EVM_ADDRESS.test(payload.subject.payoutAddress || "")) return "subject_invalid";
  if (!isRecord(payload.verification)) return "verification_invalid";
  const v = payload.verification;
  if (v.escrowStatus !== "VERIFIED") return "escrow_not_verified";
  if (!requiredString(v.rpcPolicyVersion) || !requiredString(v.rpcProviderId) || v.chainId !== "8453" || !/^\d+$/.test(v.blockNumber || "") || !TX_HASH.test(v.blockHash || "")) return "escrow_provenance_invalid";
  if (!EVM_ADDRESS.test(v.escrowContract || "") || !requiredString(v.eventSignature) || !TX_HASH.test(v.transactionHash || "")) return "escrow_event_binding_invalid";
  if (typeof v.tokenContract !== "string" || v.tokenContract.toLowerCase() !== BASE_USDC.toLowerCase() || !requiredString(v.amountBaseUnits) || !/^\d+$/.test(v.amountBaseUnits) || BigInt(v.amountBaseUnits) <= 0n) return "escrow_amount_invalid";
  if (!EVM_ADDRESS.test(v.beneficiary || "") || v.beneficiary.toLowerCase() !== payload.subject.payoutAddress.toLowerCase() || v.listingBinding !== payload.listingId) return "escrow_beneficiary_or_listing_binding_invalid";
  return null;
}

/**
 * Verify a signed AARL attestation. The caller supplies an out-of-band trusted
 * public-key registry and an atomic replay reservation function.
 * This function never authorizes execution or money movement.
 */
export async function verifyAttestation(rawEnvelope, options = {}) {
  const nowMs = Number.isFinite(options.nowMs) ? options.nowMs : Date.now();
  const maxBytes = Number.isSafeInteger(options.maxBytes) ? options.maxBytes : 64 * 1024;
  const maxAgeMs = Number.isSafeInteger(options.maxAgeMs) ? options.maxAgeMs : 5 * 60 * 1000;
  const maxFutureSkewMs = Number.isSafeInteger(options.maxFutureSkewMs) ? options.maxFutureSkewMs : 60 * 1000;
  let envelope;
  try {
    envelope = parseStrictJson(rawEnvelope, maxBytes);
  } catch (error) {
    return fail(error?.message === "payload_too_large" ? "payload_too_large" : "json_or_unicode_invalid");
  }
  if (!isRecord(envelope) || !isRecord(envelope.payload) || !isRecord(envelope.signature)) return fail("envelope_invalid");
  const { payload, signature } = envelope;
  if (signature.alg !== "Ed25519" || !requiredString(signature.keyId, 256)) return fail("signature_metadata_invalid");
  const registry = options.trustedKeys;
  const key = registry && registry[signature.keyId];
  if (!key || key.status !== "ACTIVE") return fail("key_unknown_or_inactive");
  if (!validTimestamp(key.notBefore) || (key.notAfter != null && !validTimestamp(key.notAfter))) return fail("key_validity_invalid");
  if (Date.parse(key.notBefore) > nowMs || (key.notAfter != null && Date.parse(key.notAfter) <= nowMs)) return fail("key_outside_validity");
  const schemaError = validatePayload(payload, nowMs, maxAgeMs, maxFutureSkewMs);
  if (schemaError) return fail(schemaError);
  if (!requiredString(key.publicKey, 128)) return fail("trusted_public_key_invalid");
  const publicKey = decodeBase64Url(key.publicKey, 32);
  const sigBytes = decodeBase64Url(signature.value, 64);
  if (!publicKey || !sigBytes) return fail("key_or_signature_encoding_invalid");
  let canonical;
  try {
    canonical = canonicalize(payload);
    if (typeof canonical !== "string") return fail("canonicalization_failed");
  } catch {
    return fail("canonicalization_failed");
  }
  const signedBytes = new TextEncoder().encode(DOMAIN + canonical);
  let valid = false;
  try {
    const cryptoKey = await crypto.subtle.importKey("raw", publicKey, { name: "Ed25519" }, false, ["verify"]);
    valid = await crypto.subtle.verify({ name: "Ed25519" }, cryptoKey, sigBytes, signedBytes);
  } catch {
    return fail("signature_verification_unavailable");
  }
  if (!valid) return fail("signature_invalid");
  if (typeof options.reserveReplay !== "function") return fail("atomic_replay_store_unavailable");
  let reserved = false;
  try {
    reserved = await options.reserveReplay({
      attestationId: payload.attestationId,
      nonce: payload.nonce,
      keyId: signature.keyId,
      expiresAt: payload.expiresAt
    });
  } catch {
    return fail("replay_store_error");
  }
  if (reserved !== true) return fail("attestation_replayed");
  return {
    ok: true,
    code: "ATTESTATION_VERIFIED",
    attestationId: payload.attestationId,
    source: payload.source,
    listingId: payload.listingId,
    expiresAt: payload.expiresAt,
    verification: payload.verification,
    executionAuthorization: false,
    moneyMovementAuthorized: false
  };
}
