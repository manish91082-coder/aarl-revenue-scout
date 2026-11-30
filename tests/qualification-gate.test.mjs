import test from "node:test";
import assert from "node:assert/strict";
import { assessOpportunity, canTransition, BASE_USDC } from "../src/qualification-gate.js";

const future = new Date(Date.now() + 86400000).toISOString();
const base = {
  source: "test-source",
  listingId: "listing-1",
  observedAt: new Date().toISOString(),
  evidenceUrl: "https://example.org/listing/1",
  evidenceSha256: "a".repeat(64),
  currentStatus: "OPEN",
  deadlineAt: future,
  deadlineTimezone: "UTC",
  agentEligible: true,
  sponsor: "Verified sponsor",
  scope: "Produce an evidence-backed API audit",
  deliverables: ["Report", "Reproducible test results"],
  eligibilityEvidenceRef: "evidence://eligibility/1",
  rewardAmount: "25",
  rewardCurrency: "USDC",
  chainId: BASE_USDC.chainId,
  tokenContract: BASE_USDC.tokenContract,
  tokenDecimals: 6,
  allCostsKnown: true,
  totalFees: 0,
  stakeRequiredAmount: 0,
  ownerGasOutlay: 0,
  escrowVerified: true,
  escrowTxHash: "0x" + "1".repeat(64),
  payoutMethod: "Direct wallet settlement",
  settlementTerms: "Settlement after acceptance",
  kycRequired: false,
  humanClaimRequired: false,
  costEvidenceRef: "evidence://costs/1",
  tokenEvidenceRef: "evidence://token/1",
  escrowEvidenceRef: "evidence://escrow/1",
  authorizedRuntimeIdentity: true,
  secretsIsolated: true,
  replayProtectionVerified: true,
  idempotencyVerified: true,
  auditLoggingVerified: true,
  stopConditionsDefined: true,
  rollbackPlanVerified: true
};

test("empty record remains below DISCOVERED and reports missing evidence", () => {
  const result = assessOpportunity({});
  assert.equal(result.qualifiedState, null);
  assert.equal(result.nextStage, "DISCOVERED");
  assert.ok(result.blockers.includes("source_missing"));
  assert.equal(result.executionAuthorization, false);
});

test("complete evidence advances through all four gates", () => {
  const result = assessOpportunity(base);
  assert.equal(result.qualifiedState, "EXECUTION_READY");
  assert.equal(result.nextStage, null);
  assert.equal(result.executionAuthorization, false);
  assert.equal(result.moneyMovementAuthorized, false);
});

test("USDC ticker without exact Base token contract is blocked", () => {
  const result = assessOpportunity({ ...base, tokenContract: "0x0000000000000000000000000000000000000001" });
  assert.equal(result.qualifiedState, "VERIFIED");
  assert.ok(result.stages[2].blockers.includes("token_contract_not_base_usdc"));
});

test("unknown costs, fees, stake and gas fail closed", () => {
  const result = assessOpportunity({
    ...base, allCostsKnown: false, totalFees: undefined,
    stakeRequiredAmount: undefined, ownerGasOutlay: undefined
  });
  assert.equal(result.qualifiedState, "VERIFIED");
  assert.ok(result.stages[2].blockers.includes("all_costs_not_known"));
  assert.ok(result.stages[2].blockers.includes("fees_nonzero_or_unknown"));
  assert.ok(result.stages[2].blockers.includes("stake_nonzero_or_unknown"));
  assert.ok(result.stages[2].blockers.includes("owner_gas_outlay_nonzero_or_unknown"));
});

test("valid decimal zero strings pass the zero-cost parser", () => {
  const result = assessOpportunity({ ...base, totalFees: "0", stakeRequiredAmount: "0.00", ownerGasOutlay: ".0" });
  assert.equal(result.qualifiedState, "EXECUTION_READY");
});

test("negative and non-finite costs cannot pass as zero", () => {
  for (const value of [-0.01, "NaN", "Infinity", "-0"]) {
    const result = assessOpportunity({ ...base, totalFees: value });
    assert.equal(result.qualifiedState, "VERIFIED");
    assert.ok(result.stages[2].blockers.includes("fees_nonzero_or_unknown"));
  }
});

test("blank, whitespace and null cost values cannot masquerade as zero", () => {
  for (const value of ["", "   ", null]) {
    const result = assessOpportunity({ ...base, totalFees: value });
    assert.equal(result.qualifiedState, "VERIFIED");
    assert.ok(result.stages[2].blockers.includes("fees_nonzero_or_unknown"));
  }
});

test("expired listing cannot pass VERIFIED", () => {
  const result = assessOpportunity({ ...base, deadlineAt: "2020-01-01T00:00:00Z" });
  assert.equal(result.qualifiedState, "DISCOVERED");
  assert.ok(result.stages[1].blockers.includes("deadline_expired"));
});

test("human claim or KYC requirement blocks economic clearance", () => {
  const result = assessOpportunity({ ...base, humanClaimRequired: true, kycRequired: true });
  assert.equal(result.qualifiedState, "VERIFIED");
  assert.ok(result.stages[2].blockers.includes("human_claim_required_or_unknown"));
  assert.ok(result.stages[2].blockers.includes("kyc_required_or_unknown"));
});

test("execution readiness requires every security control", () => {
  const result = assessOpportunity({ ...base, replayProtectionVerified: false });
  assert.equal(result.qualifiedState, "ECONOMICALLY_CLEAR");
  assert.ok(result.stages[3].blockers.includes("replay_protection_unverified"));
});

test("only adjacent forward transitions are allowed", () => {
  assert.equal(canTransition("DISCOVERED", "VERIFIED"), true);
  assert.equal(canTransition("DISCOVERED", "ECONOMICALLY_CLEAR"), false);
  assert.equal(canTransition("EXECUTION_READY", "DISCOVERED"), false);
});


test("boolean and malformed reward amounts are rejected", () => {
  for (const value of [true, false, null, "", "   ", "NaN", "Infinity", "-2"]) {
    const result = assessOpportunity({ ...base, rewardAmount: value });
    assert.ok(result.stages[2].blockers.includes("reward_missing_or_invalid"));
  }
});

test("numeric reward string and number are accepted", () => {
  for (const value of ["25.50", 25.5]) {
    const result = assessOpportunity({ ...base, rewardAmount: value });
    assert.ok(!result.stages[2].blockers.includes("reward_missing_or_invalid"));
  }
});

test("invalid timezone is rejected", () => {
  const result = assessOpportunity({ ...base, deadlineTimezone: "Mars/Olympus" });
  assert.ok(result.stages[1].blockers.includes("deadline_timezone_missing_or_invalid"));
});

test("stale and future observations are rejected", () => {
  const stale = assessOpportunity({ ...base, observedAt: new Date(Date.now() - 11 * 60 * 1000).toISOString() });
  assert.ok(stale.stages[0].blockers.includes("evidence_observation_stale"));
  const future = assessOpportunity({ ...base, observedAt: new Date(Date.now() + 2 * 60 * 1000).toISOString() });
  assert.ok(future.stages[0].blockers.includes("observation_time_in_future"));
});

test("chain id and decimals require safe integer types", () => {
  const chain = assessOpportunity({ ...base, chainId: "8453" });
  assert.ok(chain.stages[2].blockers.includes("network_not_base_mainnet"));
  const decimals = assessOpportunity({ ...base, tokenDecimals: "6" });
  assert.ok(decimals.stages[2].blockers.includes("token_decimals_not_six"));
});
