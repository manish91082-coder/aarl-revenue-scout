import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import { verifyAttestation } from "../src/evidence-attestation-verifier.js";

const enc = new TextEncoder();
const b64url = (bytes) => Buffer.from(bytes).toString("base64url");
const now = Date.parse("2026-11-30T12:00:00.000Z");

async function fixture(overrides = {}) {
  const pair = await webcrypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
  const publicKey = new Uint8Array(await webcrypto.subtle.exportKey("raw", pair.publicKey));
  const payload = {
    schema: "AARL-EVIDENCE-ATTESTATION-V1",
    attestationId: "att-0001",
    nonce: "nonce-0001",
    source: "marketplace-x",
    listingId: "listing-001",
    verifierId: "aarl-verifier",
    verifierVersion: "0.1.0",
    policyVersion: "policy-1",
    escrowRegistryVersion: "registry-1",
    rawEvidenceSha256: "a".repeat(64),
    normalizedFactsSha256: "b".repeat(64),
    termsSha256: "c".repeat(64),
    policySha256: "d".repeat(64),
    issuedAt: new Date(now).toISOString(),
    expiresAt: new Date(now + 4 * 60 * 1000).toISOString(),
    subject: { payoutAddress: "0x1111111111111111111111111111111111111111" },
    verification: {
      escrowStatus: "VERIFIED",
      rpcPolicyVersion: "base-finality-1",
      rpcProviderId: "rpc-provider-a",
      chainId: "8453",
      blockNumber: "123456",
      blockHash: "0x" + "e".repeat(64),
      escrowContract: "0x2222222222222222222222222222222222222222",
      eventSignature: "TaskFunded(bytes32,address,uint256)",
      transactionHash: "0x" + "f".repeat(64),
      tokenContract: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
      amountBaseUnits: "1000000",
      beneficiary: "0x1111111111111111111111111111111111111111",
      listingBinding: "listing-001"
    },
    ...overrides
  };
  const canonical = JSON.stringify(payload, Object.keys(payload).sort());
  // Use the same canonicalizer as the verifier for signing.
  const { default: canonicalize } = await import("canonicalize");
  const signed = enc.encode("AARL-EVIDENCE-ATTESTATION-V1\n" + canonicalize(payload));
  const sig = new Uint8Array(await webcrypto.subtle.sign({ name: "Ed25519" }, pair.privateKey, signed));
  const envelope = JSON.stringify({ payload, signature: { alg: "Ed25519", keyId: "test-key-1", value: b64url(sig) } });
  const replay = new Set();
  return {
    envelope,
    payload,
    publicKey: b64url(publicKey),
    options: {
      nowMs: now,
      trustedKeys: { "test-key-1": { status: "ACTIVE", publicKey: b64url(publicKey), notBefore: "2026-11-01T00:00:00.000Z" } },
      reserveReplay: async ({ attestationId, nonce }) => {
        if (replay.has(attestationId) || replay.has(nonce)) return false;
        replay.add(attestationId); replay.add(nonce); return true;
      }
    }
  };
}

test("accepts valid Ed25519 attestation with trusted key and atomic replay reservation", async () => {
  const f = await fixture();
  const result = await verifyAttestation(f.envelope, f.options);
  assert.equal(result.ok, true);
  assert.equal(result.executionAuthorization, false);
  assert.equal(result.moneyMovementAuthorized, false);
});

test("rejects duplicate keys including escaped-equivalent names before canonicalization", async () => {
  const f = await fixture();
  const duplicate = f.envelope.replace('"attestationId":"att-0001"', '"attestationId":"att-0001","attestation\\u0049d":"att-0002"');
  const result = await verifyAttestation(duplicate, f.options);
  assert.equal(result.ok, false);
  assert.equal(result.code, "json_or_unicode_invalid");
});

test("rejects payload tampering", async () => {
  const f = await fixture();
  const parsed = JSON.parse(f.envelope);
  parsed.payload.listingId = "different-listing";
  const result = await verifyAttestation(JSON.stringify(parsed), f.options);
  assert.equal(result.code, "signature_invalid");
});

test("rejects unknown key", async () => {
  const f = await fixture();
  const parsed = JSON.parse(f.envelope);
  parsed.signature.keyId = "unknown-key";
  const result = await verifyAttestation(JSON.stringify(parsed), f.options);
  assert.equal(result.code, "key_unknown_or_inactive");
});

test("rejects stale and expired attestations", async () => {
  const f = await fixture();
  const parsed = JSON.parse(f.envelope);
  parsed.payload.issuedAt = "2026-11-30T11:00:00.000Z";
  parsed.payload.expiresAt = "2026-11-30T11:04:00.000Z";
  const result = await verifyAttestation(JSON.stringify(parsed), f.options);
  assert.equal(result.code, "attestation_stale");
});

test("rejects replayed attestation and nonce", async () => {
  const f = await fixture();
  assert.equal((await verifyAttestation(f.envelope, f.options)).ok, true);
  const second = await verifyAttestation(f.envelope, f.options);
  assert.equal(second.code, "attestation_replayed");
});

test("fails closed when atomic replay storage is absent", async () => {
  const f = await fixture();
  delete f.options.reserveReplay;
  const result = await verifyAttestation(f.envelope, f.options);
  assert.equal(result.code, "atomic_replay_store_unavailable");
});

test("rejects unsafe JSON integer literals", async () => {
  const f = await fixture();
  const raw = f.envelope.replace('"amountBaseUnits":"1000000"', '"amountBaseUnits":"1000000","unsafe":9007199254740993');
  const result = await verifyAttestation(raw, f.options);
  assert.equal(result.code, "json_or_unicode_invalid");
});

test("rejects malformed UTF-8 byte input", async () => {
  const result = await verifyAttestation(new Uint8Array([0x7b, 0x22, 0x61, 0x22, 0x3a, 0xc3, 0x28, 0x7d]), {
    trustedKeys: {},
    reserveReplay: async () => true
  });
  assert.equal(result.code, "json_or_unicode_invalid");
});

test("rejects escrow evidence not bound to the signed payout subject", async () => {
  const f = await fixture();
  const parsed = JSON.parse(f.envelope);
  parsed.payload.verification.beneficiary = "0x3333333333333333333333333333333333333333";
  const { default: canonicalize } = await import("canonicalize");
  const keyPair = await webcrypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
  const publicKey = new Uint8Array(await webcrypto.subtle.exportKey("raw", keyPair.publicKey));
  const signature = new Uint8Array(await webcrypto.subtle.sign(
    { name: "Ed25519" },
    keyPair.privateKey,
    enc.encode("AARL-EVIDENCE-ATTESTATION-V1\\n" + canonicalize(parsed.payload))
  ));
  parsed.signature.keyId = "binding-key";
  parsed.signature.value = b64url(signature);
  f.options.trustedKeys["binding-key"] = {
    status: "ACTIVE",
    publicKey: b64url(publicKey),
    notBefore: "2026-11-01T00:00:00.000Z"
  };
  const result = await verifyAttestation(JSON.stringify(parsed), f.options);
  assert.equal(result.code, "escrow_beneficiary_or_listing_binding_invalid");
});
