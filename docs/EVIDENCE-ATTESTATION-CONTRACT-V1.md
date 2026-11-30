# AARL Evidence Attestation Contract v1 (Design Specification)

Status: DESIGN ONLY — not implemented, not trusted in production, and not an execution authorization.

## 1. Purpose and trust boundary

This contract defines how an independent verifier can attest to opportunity, economic, and on-chain evidence so that the Qualification Gate does not treat caller-supplied booleans as proof.

The source adapter, evidence collector, verifier, and gate are separate trust domains:

1. Source adapters collect untrusted marketplace data.
2. Evidence collector stores the exact raw response and computes its digest.
3. Independent verifier re-fetches or independently validates the source and chain facts.
4. Verifier signs a bounded attestation using a protected Ed25519 private key.
5. Gate verifies the signature, key status, freshness, replay state, and binding to the opportunity before accepting the attested facts.

A signature proves that a registered verifier signed a payload. It does not prove that the verifier's work was correct. Verifier code, RPC provenance, contract decoding, and key custody require separate audit.

No field in this contract authorizes signing, claiming, submitting work, paying fees, moving funds, or broadcasting a transaction. `EXECUTION_READY` remains a qualification label only.

## 2. Serialization and signature profile

- Payload format: UTF-8 JSON.
- Canonicalization: RFC 8785 JSON Canonicalization Scheme (JCS).
- Signature algorithm: Ed25519 (RFC 8032).
- Signature encoding: base64url without padding.
- Digest: SHA-256, lowercase hexadecimal.
- Domain separation prefix: UTF-8 bytes `AARL-EVIDENCE-ATTESTATION-V1\n`.
- Signed message: domain prefix concatenated with the JCS bytes of the payload object, excluding the detached signature envelope.
- Duplicate JSON object keys must be rejected before canonicalization.
- Non-finite numbers are forbidden. Monetary amounts and token quantities are decimal integer strings in smallest units; no floating-point monetary values.
- Unknown critical schema versions, algorithms, or required fields must fail closed.

The implementation must use a maintained, standards-conformant JCS implementation and a vetted Ed25519 implementation. It must not implement cryptographic primitives manually.

## 3. Attestation payload

Illustrative v1 shape (values are examples of types, not trusted evidence):

```json
{
  "schema": "aarl.evidence-attestation.v1",
  "attestationId": "UUID",
  "verifier": {
    "verifierId": "aarl-independent-verifier",
    "keyId": "aarl-verifier-ed25519-2026-01",
    "algorithm": "Ed25519"
  },
  "issuedAt": "RFC3339 UTC timestamp",
  "expiresAt": "RFC3339 UTC timestamp",
  "nonce": "base64url random value",
  "subject": {
    "source": "marketplace identifier",
    "listingId": "source-native immutable listing ID",
    "listingUrl": "https://...",
    "observedAt": "RFC3339 UTC timestamp",
    "rawEvidenceSha256": "64 lowercase hex characters",
    "normalizedFactsSha256": "64 lowercase hex characters",
    "termsSha256": "64 lowercase hex characters"
  },
  "opportunity": {
    "status": "OPEN",
    "deadlineAt": "RFC3339 UTC timestamp",
    "deadlineTimezone": "IANA timezone",
    "sponsorId": "source-backed sponsor identifier",
    "agentEligibility": "VERIFIED",
    "scopeSha256": "64 lowercase hex characters",
    "deliverablesSha256": "64 lowercase hex characters"
  },
  "economics": {
    "rewardAsset": {
      "chainId": 8453,
      "tokenContract": "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
      "decimals": 6,
      "amountBaseUnits": "decimal integer string"
    },
    "feesBaseUnits": "decimal integer string",
    "stakeBaseUnits": "decimal integer string",
    "ownerGasOutlayBaseUnits": "decimal integer string",
    "allCostsKnown": true,
    "kycRequired": false,
    "humanClaimRequired": false,
    "payoutDestination": "0x...",
    "settlementTermsSha256": "64 lowercase hex characters"
  },
  "escrow": {
    "verified": true,
    "chainId": 8453,
    "transactionHash": "0x followed by 64 hex characters",
    "transactionStatus": "SUCCESS",
    "blockNumber": "decimal integer string",
    "blockHash": "0x followed by 64 hex characters",
    "contractAddress": "0x...",
    "eventSignature": "0x...",
    "eventLogIndex": "decimal integer string",
    "tokenContract": "0x...",
    "amountBaseUnits": "decimal integer string",
    "beneficiary": "0x...",
    "confirmations": "decimal integer string",
    "finalityPolicyId": "base-finality-policy-v1"
  },
  "evidence": [
    {
      "kind": "listing|terms|eligibility|costs|token|escrow|payout",
      "sha256": "64 lowercase hex characters",
      "immutableReference": "evidence://..."
    }
  ],
  "policy": {
    "policyId": "aarl-zero-owner-outlay-v1",
    "policySha256": "64 lowercase hex characters"
  }
}
```

Detached envelope, stored alongside but not inside the signed payload:

```json
{
  "payload": { "...": "the exact payload above" },
  "signature": {
    "algorithm": "Ed25519",
    "keyId": "aarl-verifier-ed25519-2026-01",
    "value": "base64url-detached-signature"
  }
}
```

The envelope's `keyId` and algorithm must exactly match the signed payload's verifier metadata. Any mismatch is rejected.

## 4. Required verifier checks

### 4.1 Source evidence
- Fetch the listing independently from the declared source.
- Confirm exact listing ID, current OPEN status, deadline, sponsor, eligibility, scope, deliverables, reward, payout terms, and current fee rules.
- Preserve raw response bytes and compute SHA-256 over those exact bytes.
- Compute normalized-facts digest from a documented, versioned normalization procedure.
- Do not treat a URL, source-provided hash, or caller assertion as proof by itself.

### 4.2 Base escrow evidence
- Query an independently configured Base Mainnet RPC endpoint; verify chain ID 8453.
- Fetch the transaction receipt by hash and require successful receipt status.
- Verify transaction inclusion, block hash/number, and the configured finality policy.
- Verify expected escrow contract address and exact event signature/topic layout.
- Decode the event using a versioned audited ABI; verify token contract, amount, beneficiary, sponsor/escrow identity, and listing binding.
- Confirm Base USDC contract address and 6 decimals from independently trusted token metadata.
- Reject a merely well-formed transaction hash, an unrelated USDC transfer, an unverified event, a failed receipt, a reorged receipt, or an escrow event not bound to this listing.
- If the marketplace does not use on-chain escrow, mark escrow as unavailable and block this policy. Do not manufacture an escrow proof.

### 4.3 Economics
- Use integer base units for token amounts and exact decimal arithmetic for conversions.
- Require all fees, stake, owner-funded gas, and mandatory deposits to be known.
- Under the current zero-owner-outlay policy, any positive owner-funded amount blocks qualification.
- Verify payout destination and settlement conditions.
- Unknown KYC, human claim, fee, or payout requirements block qualification.
- Positive reward alone is not proof of positive net realized revenue.

## 5. Gate-side cryptographic validation

The gate must:
1. Reject duplicate JSON keys and unsupported schema versions.
2. Resolve `keyId` only through a trusted, locally configured key registry.
3. Require key status ACTIVE at issuance and at verification; reject revoked or unknown keys.
4. Validate the Ed25519 signature over the exact domain-separated JCS payload bytes.
5. Validate issuedAt/expiresAt, maximum permitted validity, clock-skew tolerance, and source observation age.
6. Verify every required digest and evidence reference against immutable evidence records.
7. Bind source + listing ID + terms digest + economics + escrow transaction/event + payout destination into one attestation.
8. Reserve `attestationId` and `nonce` atomically with unique constraints; duplicates fail closed.
9. Recheck that the listing is still open and deadline has not passed before any later task-specific human review.
10. Return structured verification outcomes; never return an execution or money-movement authorization.

Suggested conservative initial policy: maximum attestation lifetime 5 minutes; maximum source observation age 10 minutes; future clock skew at most 60 seconds. These are policy defaults requiring validation against source latency and Base RPC finality, not universal constants. A chain reorg or changed listing invalidates the attestation immediately.

## 6. Key registry and lifecycle

Trusted registry entry fields:
- `keyId`
- `algorithm`
- `publicKey` (raw 32-byte Ed25519 public key, base64url)
- `verifierId`
- `notBefore`
- `notAfter`
- `status` (ACTIVE, RETIRED, REVOKED)
- `createdAt`
- `revokedAt` and `revocationReason`, when applicable

Registry trust anchor must be provisioned out-of-band and reviewed. A key cannot introduce itself as trusted. Key rotation uses a new key ID; old keys may verify historical attestations only under an explicit historical-validation policy. Revocation must override ordinary validity. Private keys remain in an isolated secret manager or hardware-backed signer, never in Git, database rows, logs, issue comments, Dropbox, or chat.

## 7. Replay and immutable evidence storage

- Unique database constraints on `attestationId` and `nonce`.
- Atomic insert/reservation; no read-then-write race.
- Store payload bytes, canonical payload digest, detached signature, key ID, verifier version, verification result, and evidence references.
- Evidence objects are immutable; corrections create new evidence versions and a new attestation.
- Never overwrite a previously signed payload.
- Retain failed verification attempts with bounded, redacted audit details.

## 8. Failure codes

Minimum machine-readable outcomes:
- `ATTESTATION_SCHEMA_INVALID`
- `ATTESTATION_CANONICALIZATION_FAILED`
- `ATTESTATION_KEY_UNKNOWN`
- `ATTESTATION_KEY_REVOKED`
- `ATTESTATION_KEY_NOT_VALID_AT_ISSUANCE`
- `ATTESTATION_SIGNATURE_INVALID`
- `ATTESTATION_EXPIRED`
- `ATTESTATION_NOT_YET_VALID`
- `ATTESTATION_REPLAYED`
- `ATTESTATION_EVIDENCE_HASH_MISMATCH`
- `ATTESTATION_SUBJECT_MISMATCH`
- `LISTING_NOT_OPEN`
- `LISTING_TERMS_CHANGED`
- `BASE_CHAIN_MISMATCH`
- `ESCROW_RECEIPT_MISSING_OR_FAILED`
- `ESCROW_EVENT_MISMATCH`
- `ESCROW_NOT_FINAL`
- `TOKEN_CONTRACT_MISMATCH`
- `PAYOUT_DESTINATION_MISMATCH`
- `ECONOMICS_UNKNOWN_OR_NONZERO_OWNER_OUTLAY`
- `KYC_OR_HUMAN_CLAIM_REQUIRED`
- `POLICY_VERSION_MISMATCH`

All failures are fail-closed. No automatic fallback may silently downgrade a failed verification to a preliminary pass.

## 9. Required adversarial test matrix

At minimum, test:
- Valid signature with exact payload.
- One-byte payload mutation.
- Signature from an unknown, expired, or revoked key.
- Envelope/payload key ID mismatch.
- Duplicate JSON keys.
- Invalid/non-canonical payload representation.
- Expired and future-issued attestation.
- Stale source observation.
- Duplicate attestation ID and nonce under concurrent requests.
- Raw evidence hash mismatch and terms hash mismatch.
- Listing ID, payout address, token, amount, or chain substitution.
- Successful transaction with wrong contract or wrong event.
- Failed receipt, missing receipt, reorg, insufficient finality, wrong beneficiary.
- Fee, stake, gas, KYC, or human-claim field changed after signing.
- Valid signature from a verifier whose evidence is stale or contradicted by independent re-fetch.

## 10. Explicit non-goals and release gate

This document does not implement cryptographic verification, RPC queries, key custody, evidence storage, or adapter integration. No private/public key pair is generated by this design task.

Release remains blocked until:
- The contract is implemented and independently reviewed.
- The trusted key bootstrap and revocation path are tested.
- Base escrow verification is tested against real receipts and known contract events.
- Adversarial tests pass on exact commit SHA.
- The gate rejects unsigned or caller-asserted trust booleans.
- No execution, signing, claiming, submission, payment, or fund movement is enabled by this contract.


## 11. Mandatory security clarifications before implementation

These clarifications are normative. They close gaps identified during the design review and must be implemented before any verifier is treated as production-trusted.

### 11.1 Escrow contract and event registry

- There is no universal escrow contract or event signature assumed by this specification.
- Maintain a separately reviewed, versioned allowlist keyed by marketplace + sponsor/escrow identity + network. Each entry must identify the exact chain ID, escrow contract address, deployed-code identity where applicable, ABI/version, event signature and indexed/non-indexed field layout, token contract, and the supported listing-binding mechanism.
- A transaction hash, USDC Transfer event, or generic event emitted by an unregistered contract is not escrow proof.
- If the sponsor's escrow contract, ABI, event semantics, or listing binding cannot be independently established, return an explicit unsupported/unverifiable result and block economic clearance. Never infer or fabricate an escrow address or event.
- Registry changes require review, immutable versioning, and an effective time. Historical attestations must retain the exact registry version used.

### 11.2 Attested verifier output versus caller assertions

- The `escrow.verified` field is only a verifier-produced conclusion inside a signed attestation. It must never be accepted from a marketplace adapter, API caller, task record, or unsigned JSON object.
- The gate must verify the signature, trusted key status, schema, freshness, evidence digests, subject binding, and verifier policy before it interprets any attested result.
- Prefer a structured `verification` object containing the verifier ID/version, registry version, RPC observation references, receipt status, block reference, finality result, decoded contract/event identity, token, amount, beneficiary, and listing-binding result. A lone boolean is insufficient as an auditable record.
- A valid signature authenticates the verifier's statement, not the correctness of its code or data. Verifier implementation and trust bootstrap require independent review.

### 11.3 RPC provenance, finality, and reorganisation handling

- Record RPC provider identity, endpoint configuration ID (never credentials), chain ID response, request time, response digest/reference, block number, block hash, and the finality policy/version used.
- For high-value or contested escrow evidence, require corroboration from independently operated RPC sources. Two endpoints backed by the same underlying provider or infrastructure do not count as independent corroboration.
- Re-fetch the receipt and canonical block reference immediately before any later human review or execution-stage transition. If the receipt disappears, block hash changes, or the chain reorganises, invalidate the attestation and return to a blocked state.
- Define finality in a versioned Base-specific policy. Do not treat a fixed confirmation count as universal finality without documenting its threat model.

### 11.4 Duplicate-key JSON and canonicalization

- Duplicate JSON keys must be detected while parsing the original UTF-8 bytes, before conversion to an ordinary JavaScript object. A normal `JSON.parse` result cannot prove that the source had no duplicate keys.
- Reject invalid UTF-8, duplicate keys at any nesting depth, unsupported numeric representations, and payloads that cannot be reproduced exactly under the selected RFC 8785 implementation.
- Preserve the exact original payload bytes separately from the canonical bytes and record both digests. Verify the signature over the specified canonical bytes only.

### 11.5 Evidence storage and source freshness

- Immutable evidence references must resolve to retained bytes or an independently retrievable immutable object version, not merely a mutable URL.
- Store object version/generation, content length, media type, capture timestamp, source response status, and relevant cache/ETag metadata where available. ETag is metadata, not a cryptographic digest.
- The verifier must independently re-fetch the listing and compare all decision-critical facts, including terms, eligibility, fees, payout network, payout asset contract, amount, deadline, and settlement conditions.
- A valid signature over stale, incomplete, or contradicted evidence must fail verification. Changed terms or economics require a new evidence bundle and attestation.

### 11.6 Verifier software identity and trust bootstrap

- Bind the verifier software release/version, source commit or reproducible build identity, policy version, escrow registry version, and normalization procedure version into the attestation.
- The public-key trust anchor must be provisioned out-of-band. A key included in an attestation cannot make itself trusted.
- Key revocation, verifier compromise, and policy rollback must have an explicit incident procedure. Revocation must invalidate current attestations immediately; historical verification must be separately labelled and must never restore execution eligibility.
- Test keys may be generated ephemerally inside isolated test processes only. No production keypair is generated or stored by this design change.

### 11.7 Release-blocking rule

Implementation must not proceed to production trust until the above requirements have adversarial tests and independent review. Unsupported marketplace escrow designs remain blocked under the current zero-owner-outlay policy. All outcomes remain qualification evidence only; execution, signing, claiming, submission, payment, and fund movement remain disabled.
