export const QUALIFICATION_STATES = Object.freeze([
  "DISCOVERED",
  "VERIFIED",
  "ECONOMICALLY_CLEAR",
  "EXECUTION_READY"
]);

export const BASE_USDC = Object.freeze({
  chainId: 8453,
  tokenContract: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
  decimals: 6
});

const present = (value) => typeof value === "string" && value.trim().length > 0;
const positive = (value) => {
  if (typeof value === "number") return Number.isFinite(value) && value > 0;
  if (typeof value !== "string" || !/^(?:\\d+(?:\\.\\d*)?|\\.\\d+)$/.test(value.trim())) return false;
  return Number.isFinite(Number(value)) && Number(value) > 0;
};
const validTimezone = (value) => {
  if (!present(value)) return false;
  try { new Intl.DateTimeFormat("en-US", { timeZone: value }).format(0); return true; }
  catch { return false; }
};
const zero = (value) => {
  if (typeof value === "number") return Number.isFinite(value) && value === 0;
  if (typeof value !== "string") return false;
  const normalized = value.trim();
  return /^(?:\d+(?:\.\d*)?|\.\d+)$/.test(normalized) && Number(normalized) === 0;
};
const hash = (value) => /^0x[0-9a-fA-F]{64}$/.test(String(value || ""));
const url = (value) => {
  try { const parsed = new URL(value); return parsed.protocol === "https:"; }
  catch { return false; }
};

/**
 * Pure, fail-closed qualification assessment.
 * This function never authorizes signing, submission, claiming or fund movement.
 * Evidence references must point to immutable, independently reviewable records.
 */
export function assessOpportunity(input = {}, nowMs = Date.now()) {
  const x = input;
  const stages = [];
  const discovered = [];
  if (!present(x.source)) discovered.push("source_missing");
  if (!present(x.listingId)) discovered.push("listing_id_missing");
  const observedAt = Date.parse(x.observedAt || "");
  if (!Number.isFinite(observedAt)) discovered.push("observation_time_missing_or_invalid");
  else if (observedAt > nowMs + 60_000) discovered.push("observation_time_in_future");
  else if (nowMs - observedAt > 10 * 60 * 1000) discovered.push("evidence_observation_stale");
  if (!url(x.evidenceUrl)) discovered.push("evidence_url_missing_or_invalid");
  if (!present(x.evidenceSha256) || !/^[a-f0-9]{64}$/i.test(x.evidenceSha256)) discovered.push("evidence_hash_missing_or_invalid");
  stages.push({ state: "DISCOVERED", blockers: discovered });

  const verified = [];
  if (x.currentStatus !== "OPEN") verified.push("listing_not_confirmed_open");
  const deadline = Date.parse(x.deadlineAt || "");
  if (!Number.isFinite(deadline)) verified.push("deadline_missing_or_invalid");
  else if (deadline <= nowMs) verified.push("deadline_expired");
  if (x.agentEligible !== true) verified.push("agent_not_eligible_or_unverified");
  if (!present(x.sponsor)) verified.push("sponsor_unverified");
  if (!present(x.scope)) verified.push("scope_ambiguous");
  if (!Array.isArray(x.deliverables) || x.deliverables.length === 0 || x.deliverables.some(v => !present(v))) verified.push("deliverables_missing_or_ambiguous");
  if (!present(x.eligibilityEvidenceRef)) verified.push("eligibility_evidence_missing");
  if (!validTimezone(x.deadlineTimezone)) verified.push("deadline_timezone_missing_or_invalid");
  stages.push({ state: "VERIFIED", blockers: verified });

  const economics = [];
  if (!positive(x.rewardAmount)) economics.push("reward_missing_or_invalid");
  if (x.rewardCurrency !== "USDC") economics.push("payout_not_usdc");
  if (!Number.isSafeInteger(x.chainId) || x.chainId !== BASE_USDC.chainId) economics.push("network_not_base_mainnet");
  if (String(x.tokenContract || "").toLowerCase() !== BASE_USDC.tokenContract.toLowerCase()) economics.push("token_contract_not_base_usdc");
  if (!Number.isSafeInteger(x.tokenDecimals) || x.tokenDecimals !== BASE_USDC.decimals) economics.push("token_decimals_not_six");
  if (x.allCostsKnown !== true) economics.push("all_costs_not_known");
  if (!zero(x.totalFees)) economics.push("fees_nonzero_or_unknown");
  if (!zero(x.stakeRequiredAmount)) economics.push("stake_nonzero_or_unknown");
  if (!zero(x.ownerGasOutlay)) economics.push("owner_gas_outlay_nonzero_or_unknown");
  if (x.escrowVerified !== true || !hash(x.escrowTxHash)) economics.push("escrow_unverified");
  if (!present(x.payoutMethod)) economics.push("payout_method_unverified");
  if (!present(x.settlementTerms)) economics.push("settlement_timing_unverified");
  if (x.kycRequired !== false) economics.push("kyc_required_or_unknown");
  if (x.humanClaimRequired !== false) economics.push("human_claim_required_or_unknown");
  if (!present(x.costEvidenceRef)) economics.push("cost_evidence_missing");
  if (!present(x.tokenEvidenceRef)) economics.push("token_network_evidence_missing");
  if (!present(x.escrowEvidenceRef)) economics.push("escrow_evidence_missing");
  stages.push({ state: "ECONOMICALLY_CLEAR", blockers: economics });

  const execution = [];
  if (x.authorizedRuntimeIdentity !== true) execution.push("authorized_runtime_identity_missing");
  if (x.secretsIsolated !== true) execution.push("secret_isolation_unverified");
  if (x.replayProtectionVerified !== true) execution.push("replay_protection_unverified");
  if (x.idempotencyVerified !== true) execution.push("idempotency_unverified");
  if (x.auditLoggingVerified !== true) execution.push("audit_logging_unverified");
  if (x.stopConditionsDefined !== true) execution.push("stop_conditions_missing");
  if (x.rollbackPlanVerified !== true) execution.push("rollback_plan_unverified");
  stages.push({ state: "EXECUTION_READY", blockers: execution });

  let qualifiedState = null;
  for (const stage of stages) {
    if (stage.blockers.length !== 0) break;
    qualifiedState = stage.state;
  }
  const firstBlocked = stages.find(stage => stage.blockers.length !== 0);
  return {
    qualifiedState,
    nextStage: firstBlocked?.state || null,
    blockers: firstBlocked?.blockers || [],
    stages,
    executionAuthorization: false,
    moneyMovementAuthorized: false
  };
}

export function canTransition(from, to) {
  const index = QUALIFICATION_STATES.indexOf(from);
  return index >= 0 && QUALIFICATION_STATES[index + 1] === to;
}
