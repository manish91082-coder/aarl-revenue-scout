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
