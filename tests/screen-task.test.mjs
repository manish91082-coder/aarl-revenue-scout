import test from "node:test";
import assert from "node:assert/strict";
import { screenTask } from "../src/index.js";

const future = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

function validTask(overrides = {}) {
  return {
    id: `0x${"a".repeat(64)}`,
    referenceCode: "TSK-TEST001",
    description: "Prepare a short independent technical analysis with reproducible evidence.",
    reward: "5000000",
    netReward: "5000000",
    status: "open",
    chainId: 8453,
    expiryTime: future,
    mode: "bounty",
    stakeRequired: false,
    stakeBps: 0,
    platformFeeBps: 0,
    submissionCount: 10,
    escrowTxHash: `0x${"b".repeat(64)}`,
    identity: [],
    verifiedBy: [],
    tags: [],
    capabilities: [],
    ...overrides
  };
}

test("valid Base bounty is preliminary only and retains verification gaps", () => {
  const result = screenTask(validTask());
  assert.equal(result.preliminary, 1);
  assert.deepEqual(result.flags, []);
  assert.ok(result.verificationGaps.includes("escrow_transaction_and_expected_event_not_explorer_verified"));
});

test("zero-stake claim is preliminary without bounty submission-count requirements", () => {
  const result = screenTask(validTask({ mode: "claim", submissionCount: undefined }));
  assert.equal(result.preliminary, 1);
  assert.deepEqual(result.flags, []);
});

test("claim tasks requiring any stake are excluded", () => {
  const result = screenTask(validTask({ mode: "claim", submissionCount: undefined, stakeRequired: true, stakeBps: 1 }));
  assert.equal(result.preliminary, 0);
  assert.ok(result.flags.includes("stake_required_or_unreadable"));
});

test("promotional work is excluded", () => {
  const result = screenTask(validTask({ description: "Publish the results on X and promote the project." }));
  assert.equal(result.preliminary, 0);
  assert.ok(result.flags.includes("promotion_or_audience_action"));
});

test("stake and nonzero platform fees are excluded", () => {
  const result = screenTask(validTask({ stakeRequired: true, platformFeeBps: 100 }));
  assert.ok(result.flags.includes("stake_required_or_unreadable"));
  assert.ok(result.flags.includes("platform_fee_nonzero"));
});

test("unknown stake and fee fields fail closed", () => {
  const result = screenTask(validTask({ stakeRequired: undefined, platformFeeBps: undefined }));
  assert.equal(result.preliminary, 0);
  assert.ok(result.flags.includes("stake_required_or_unreadable"));
  assert.ok(result.flags.includes("platform_fee_unreadable"));
});

test("expired tasks are excluded", () => {
  const result = screenTask(validTask({ expiryTime: "2020-01-01T00:00:00.000Z" }));
  assert.ok(result.flags.includes("expired"));
});

test("list response defers identity requirement checks to detail review", () => {
  const result = screenTask(validTask());
  assert.equal(result.preliminary, 1);
  assert.ok(result.verificationGaps.includes("full_task_detail_legal_terms_and_identity_requirements_not_reviewed"));
});

test("high submission count is excluded", () => {
  const result = screenTask(validTask({ submissionCount: 50 }));
  assert.equal(result.preliminary, 0);
  assert.ok(result.flags.includes("submission_fee_threshold_reached"));
});

test("non-Base tasks are excluded", () => {
  const result = screenTask(validTask({ chainId: 1 }));
  assert.equal(result.preliminary, 0);
  assert.ok(result.flags.includes("not_base_mainnet_or_chain_unreadable"));
});

test("missing chain ID fails closed", () => {
  const result = screenTask(validTask({ chainId: undefined }));
  assert.equal(result.preliminary, 0);
  assert.ok(result.flags.includes("not_base_mainnet_or_chain_unreadable"));
});

import { screenSuperteamListing } from "../src/index.js";

function validSuperteam(overrides = {}) {
  return {
    id: "st-listing-001",
    slug: "agent-api-audit",
    title: "Build an independent API audit",
    description: "Prepare a reproducible technical report with evidence.",
    status: "OPEN",
    agentAccess: "AGENT_ALLOWED",
    currency: "USDC",
    amount: 150,
    deadline: future,
    compensationType: "fixed",
    platformFeeBps: 0,
    ...overrides
  };
}

test("eligible fixed-USDC Superteam agent listing remains preliminary with payout gaps", () => {
  const result = screenSuperteamListing(validSuperteam());
  assert.equal(result.preliminary, 1);
  assert.deepEqual(result.flags, []);
  assert.ok(result.verificationGaps.includes("human_operator_must_complete_profile_and_claim_payout_after_award"));
});

test("unknown Superteam fee fields fail closed", () => {
  const result = screenSuperteamListing(validSuperteam({ platformFeeBps: undefined }));
  assert.equal(result.preliminary, 0);
  assert.ok(result.flags.includes("fee_or_cost_unknown"));
});

test("whitespace-only Superteam fee strings fail closed", () => {
  const result = screenSuperteamListing(validSuperteam({ platformFeeBps: "   " }));
  assert.equal(result.preliminary, 0);
  assert.ok(result.flags.includes("fee_or_cost_unknown"));
});

test("boolean Superteam fee values fail closed", () => {
  const result = screenSuperteamListing(validSuperteam({ platformFeeBps: false }));
  assert.equal(result.preliminary, 0);
  assert.ok(result.flags.includes("fee_or_cost_unknown"));
});

test("a positive secondary Superteam fee cannot be masked by zero platform fee", () => {
  const result = screenSuperteamListing(validSuperteam({ platformFeeBps: 0, entryFee: 5 }));
  assert.equal(result.preliminary, 0);
  assert.ok(result.flags.includes("nonzero_platform_or_entry_fee"));
});

test("human-only Superteam listing is excluded", () => {
  const result = screenSuperteamListing(validSuperteam({ agentAccess: "HUMAN_ONLY" }));
  assert.equal(result.preliminary, 0);
  assert.ok(result.flags.includes("agent_access_unverified_or_not_allowed"));
});

test("non-USDC Superteam reward is excluded", () => {
  const result = screenSuperteamListing(validSuperteam({ currency: "SOL" }));
  assert.equal(result.preliminary, 0);
  assert.ok(result.flags.includes("payout_not_usdc"));
});

test("promotional Superteam work is excluded", () => {
  const result = screenSuperteamListing(validSuperteam({ description: "Publish a thread on X and promote our project." }));
  assert.equal(result.preliminary, 0);
  assert.ok(result.flags.includes("promotion_or_audience_action"));
});

test("expired Superteam listing is excluded", () => {
  const result = screenSuperteamListing(validSuperteam({ deadline: "2020-01-01T00:00:00Z" }));
  assert.equal(result.preliminary, 0);
  assert.ok(result.flags.includes("expired"));
});

test("unknown compensation and deadline fail closed", () => {
  const result = screenSuperteamListing(validSuperteam({ currency: "", amount: undefined, deadline: "" }));
  assert.equal(result.preliminary, 0);
  assert.ok(result.flags.includes("payout_currency_unreadable"));
  assert.ok(result.flags.includes("fixed_reward_amount_unreadable"));
  assert.ok(result.flags.includes("deadline_missing_or_invalid"));
});

test("variable or range compensation is excluded", () => {
  const result = screenSuperteamListing(validSuperteam({ compensationType: "range" }));
  assert.equal(result.preliminary, 0);
  assert.ok(result.flags.includes("variable_or_non_fixed_compensation"));
});
