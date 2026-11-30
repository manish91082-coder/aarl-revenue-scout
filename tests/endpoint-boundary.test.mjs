import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";

function mockDb({ taskRows = [], superteamRows = [] } = {}) {
  return {
    prepare(sql) {
      return {
        bind() {
          return {
            async all() {
              if (sql.includes("FROM task_state WHERE preliminary=1")) {
                return { results: taskRows };
              }
              if (sql.includes("FROM external_task_state WHERE source='superteam' AND preliminary=1")) {
                return { results: superteamRows };
              }
              throw new Error("unexpected_query");
            }
          };
        }
      };
    }
  };
}

async function request(path, rows = {}) {
  const response = await worker.fetch(
    new Request("https://aarl.test" + path, { method: "GET" }),
    { DB: mockDb(rows) }
  );
  return { response, body: await response.json() };
}

test("Taskmarket candidates endpoint labels results preliminary-only and exposes no execution authorization", async () => {
  const candidate = {
    task_id: "0x" + "a".repeat(64),
    title: "Independent technical analysis",
    preliminary: 1,
    exclusion_flags: "[]",
    verification_gaps: JSON.stringify([
      "payment_token_contract_and_decimals_not_independently_verified",
      "escrow_transaction_and_expected_event_not_explorer_verified"
    ])
  };
  const { response, body } = await request("/candidates", { taskRows: [candidate] });
  assert.equal(response.status, 200);
  assert.equal(body.candidates.length, 1);
  assert.equal(body.candidates[0].preliminary, 1);
  assert.match(body.qualification, /Preliminary only/i);
  assert.doesNotMatch(body.qualification, /execution.?ready/i);
  assert.equal(body.executionAuthorization, undefined);
  assert.equal(body.moneyMovementAuthorized, undefined);
  assert.equal(body.candidates[0].qualificationState, undefined);
});

test("Superteam candidates endpoint labels results preliminary-only and preserves human-claim warning", async () => {
  const candidate = {
    task_id: "st-listing-001",
    title: "Independent API audit",
    preliminary: 1,
    exclusion_flags: "[]",
    verification_gaps: JSON.stringify([
      "payout_token_contract_and_network_not_independently_verified",
      "human_operator_must_complete_profile_and_claim_payout_after_award"
    ])
  };
  const { response, body } = await request("/sources/superteam/candidates", { superteamRows: [candidate] });
  assert.equal(response.status, 200);
  assert.equal(body.candidates.length, 1);
  assert.equal(body.candidates[0].preliminary, 1);
  assert.match(body.qualification, /Preliminary only/i);
  assert.match(body.qualification, /human operator/i);
  assert.equal(body.executionAuthorization, undefined);
  assert.equal(body.moneyMovementAuthorized, undefined);
  assert.equal(body.candidates[0].qualificationState, undefined);
});

test("candidate endpoints return an empty list when no preliminary records exist", async () => {
  for (const path of ["/candidates", "/sources/superteam/candidates"]) {
    const { response, body } = await request(path);
    assert.equal(response.status, 200);
    assert.deepEqual(body.candidates, []);
    assert.match(body.qualification, /Preliminary only/i);
  }
});

test("Worker rejects non-GET methods, including candidate route writes", async () => {
  const response = await worker.fetch(
    new Request("https://aarl.test/candidates", { method: "POST" }),
    { DB: mockDb() }
  );
  assert.equal(response.status, 405);
  assert.deepEqual(await response.json(), { error: "method_not_allowed" });
});
