const TASKS_URLS = [
  "https://api.taskmarket.dev/api/tasks?chainId=8453&status=open&mode=claim&sort=reward_desc&limit=25",
  "https://api.taskmarket.dev/api/tasks?chainId=8453&status=open&mode=bounty&sort=reward_desc&limit=25"
];
const VERSION = "aarl-revenue-scout-1.4.0";
const MAX_TASKS = 25;
const LEASE_MS = 4 * 60 * 1000;
const NEXT_CYCLE_DELAY_MS = 60 * 1000;

const PROMO_PATTERNS = [
  /publish\s+(?:on|to)\s+(?:x|twitter|bluesky|medium|dev\.to|linkedin|reddit)/i,
  /post\s+(?:on|to)\s+(?:x|twitter|bluesky|medium|dev\.to|linkedin|reddit)/i,
  /promot(?:e|ional|ion|ing)\s+(?:the\s+)?(?:project|brand|token|product|service)/i,
  /customer\s+acquisition|grow\s+(?:our\s+)?audience|drive\s+traffic/i,
  /give\s+(?:a\s+)?star\s+to\s+(?:the\s+)?(?:open.source\s+)?project/i,
  /follow\s+(?:our|us|the)\s+(?:x|twitter|bluesky|github)/i,
  /share\s+(?:your|the)\s+findings\s+on\s+(?:x|twitter|bluesky)/i,
  /\b(?:publish|post|share|thread|tweet|promote|promotion)\b[\s\S]{0,120}\b(?:x|twitter|bluesky|medium|dev\.to|linkedin|reddit|instagram|tiktok)\b/i,
];
const AGE_PATTERNS = [
  /first.timers?\s+only/i,
  /(?:account|agent\s+id|worker\s+account).{0,80}(?:at\s+least|minimum|min\.?\s*)\s*7\s*days/i,
  /7.day.old/i,
  /new\s+to\s+the\s+payout\s+ledger/i
];

function clean(value, max = 512) {
  return String(value ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").slice(0, max);
}
function json(data, status = 200) {
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" }
  });
}
export function screenTask(task, nowMs = Date.now()) {
  const flags = [];
  const expiryMs = Date.parse(task.expiryTime || "");
  const description = clean(task.description, 8000);
  const submissions = Number(task.submissionCount);
  const reward = Number(task.reward);
  if (task.status !== "open") flags.push("not_open");
  if (task.submissionWindowOpen === false) flags.push("submission_window_closed");
  if (!Number.isFinite(expiryMs)) flags.push("deadline_missing_or_invalid");
  else if (expiryMs <= nowMs) flags.push("expired");
  if (task.chainId == null || Number(task.chainId) !== 8453) flags.push("not_base_mainnet_or_chain_unreadable");
  if (!["bounty", "claim"].includes(task.mode)) flags.push("unsupported_task_mode");
  if (typeof task.stakeRequired !== "boolean" || task.stakeRequired === true || Number(task.stakeBps || 0) > 0) flags.push("stake_required_or_unreadable");
  if (task.platformFeeBps == null) flags.push("platform_fee_unreadable");
  else if (Number(task.platformFeeBps) !== 0) flags.push("platform_fee_nonzero");
  if (task.mode === "bounty") {
    if (!Number.isFinite(submissions) || task.submissionCount == null) flags.push("submission_count_unavailable");
    else if (submissions >= 50) flags.push("submission_fee_threshold_reached");
  }
  if (!Number.isFinite(reward) || reward <= 0) flags.push("reward_missing_or_invalid");
  if (PROMO_PATTERNS.some((p) => p.test(description))) flags.push("promotion_or_audience_action");
  if (AGE_PATTERNS.some((p) => p.test(description))) flags.push("account_age_or_first_timer_gate");
  if (!task.escrowTxHash) flags.push("escrow_tx_missing");

  const verificationGaps = [
    "payment_token_contract_and_decimals_not_independently_verified",
    "escrow_transaction_and_expected_event_not_explorer_verified",
    "full_task_detail_legal_terms_and_identity_requirements_not_reviewed",
    "worker_account_eligibility_and_delivery_feasibility_not_verified",
    "worker_specific_submission_fee_and_free_quota_not_verified",
    "requester_acceptance_and_settlement_timing_not_verified"
  ];
  const result = {
    id: clean(task.id, 128),
    code: clean(task.referenceCode, 32),
    title: clean(description.split(/\r?\n/).map((x) => x.trim()).find(Boolean) || "Untitled task", 180),
    chainId: 8453,
    mode: clean(task.mode, 32),
    status: clean(task.status, 32),
    rewardRaw: clean(task.reward, 64),
    netRewardRaw: clean(task.netReward, 64),
    submissionCount: Number.isFinite(submissions) ? submissions : null,
    stakeRequired: task.stakeRequired === true ? 1 : 0,
    stakeBps: Number(task.stakeBps || 0),
    platformFeeBps: Number(task.platformFeeBps || 0),
    expiryTime: Number.isFinite(expiryMs) ? new Date(expiryMs).toISOString() : null,
    escrowTxHash: clean(task.escrowTxHash, 80),
    preliminary: flags.length === 0 ? 1 : 0,
    flags,
    verificationGaps,
    description,
    rawMeta: JSON.stringify({
      tags: Array.isArray(task.tags) ? task.tags : [],
      requesterActorType: task.requesterActorType || null,
      requesterAgentId: task.requesterAgentId || null,
      requesterPubkey: task.requesterPubkey || null,
      taskVisibility: task.taskVisibility || null,
      submissionVisibility: task.submissionVisibility || null,
      submissionWindowOpen: task.submissionWindowOpen ?? null,
      evaluator: task.evaluator || null,
      evaluatorFeeBps: task.evaluatorFeeBps ?? null,
      evaluationWindow: task.evaluationWindow ?? null,
      appealWindow: task.appealWindow ?? null,
      disputeResolver: task.disputeResolver || null
    }).slice(0, 12000)
  };
  result.fingerprint = JSON.stringify(result);
  return result;
}
async function fetchTaskSnapshot() {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const responses = await Promise.all(TASKS_URLS.map(async (url) => {
      const response = await fetch(url, {
        headers: { accept: "application/json", "user-agent": "AARL-Execution-Scout/1.3.0" },
        signal: controller.signal
      });
      if (!response.ok) throw new Error("taskmarket_http_" + response.status);
      const payload = await response.json();
      if (!payload || !Array.isArray(payload.tasks)) throw new Error("invalid_taskmarket_payload");
      return { url, tasks: payload.tasks.slice(0, MAX_TASKS) };
    }));
    const seen = new Map();
    for (const group of responses) for (const task of group.tasks) seen.set(task.id, task);
    return { status: 200, sources: TASKS_URLS, tasks: [...seen.values()] };
  } finally { clearTimeout(timeout); }
}

const SUPERTEAM_LISTINGS_URL = "https://superteam.fun/api/agents/listings/live";
const SUPERTEAM_SCAN_INTERVAL_MS = 5 * 60 * 1000;

export function screenSuperteamListing(item, nowMs = Date.now()) {
  const flags = [];
  const title = clean(item.title || item.name || item.slug || "Untitled listing", 180);
  const description = clean([
    item.description, item.brief, item.summary, item.requirements, item.deliverables
  ].filter((x) => typeof x === "string").join("\n"), 8000);
  const combined = (title + "\n" + description).toLowerCase();
  const agentAccess = String(item.agentAccess || "").toUpperCase();
  const status = String(item.status || item.state || "").toUpperCase();
  const rewardObject = item.reward || item.compensation || item.prize || {};
  const currency = String(
    item.currency || item.rewardCurrency || item.tokenSymbol ||
    rewardObject.currency || rewardObject.token || ""
  ).toUpperCase();
  const amountRaw = item.amount ?? item.rewardAmount ?? item.prizeAmount ??
    (typeof rewardObject === "object" ? (rewardObject.amount ?? rewardObject.value) : rewardObject);
  const amount = Number(amountRaw);
  const deadlineRaw = item.deadline || item.dueDate || item.endDate || item.endsAt || item.expiresAt || "";
  const deadlineMs = Date.parse(deadlineRaw);

  if (!["AGENT_ALLOWED", "AGENT_ONLY"].includes(agentAccess)) flags.push("agent_access_unverified_or_not_allowed");
  if (status !== "OPEN" && status !== "ACTIVE") flags.push(status ? "listing_not_open" : "listing_status_unreadable");
  if (!Number.isFinite(deadlineMs)) flags.push("deadline_missing_or_invalid");
  else if (deadlineMs <= nowMs) flags.push("expired");
  if (currency !== "USDC") flags.push(currency ? "payout_not_usdc" : "payout_currency_unreadable");
  if (!Number.isFinite(amount) || amount <= 0) flags.push("fixed_reward_amount_unreadable");
  const feeFields = ["platformFeeBps", "platformFee", "entryFee", "submissionFee"];
  const suppliedFeeFields = feeFields.filter((key) => Object.hasOwn(item, key));
  if (suppliedFeeFields.length === 0) {
    flags.push("fee_or_cost_unknown");
  } else {
    let feeUnknown = false;
    let nonzeroFee = false;
    for (const key of suppliedFeeFields) {
      const rawFee = item[key];
      if (typeof rawFee === "number") {
        if (!Number.isFinite(rawFee) || rawFee < 0) feeUnknown = true;
        else if (rawFee > 0) nonzeroFee = true;
      } else if (typeof rawFee === "string") {
        const normalizedFee = rawFee.trim();
        if (!/^(?:\\d+(?:\\.\\d*)?|\\.\\d+)$/.test(normalizedFee)) {
          feeUnknown = true;
        } else {
          const parsedFee = Number(normalizedFee);
          if (!Number.isFinite(parsedFee)) feeUnknown = true;
          else if (parsedFee > 0) nonzeroFee = true;
        }
      } else {
        feeUnknown = true;
      }
    }
    if (feeUnknown) flags.push("fee_or_cost_unknown");
    if (nonzeroFee) flags.push("nonzero_platform_or_entry_fee");
  }
  const compensationType = String(item.compensationType || rewardObject.type || "").toLowerCase();
  if (["range", "variable", "revenue_share", "revshare", "equity"].some((x) => compensationType.includes(x))) {
    flags.push("variable_or_non_fixed_compensation");
  }
  if (PROMO_PATTERNS.some((p) => p.test(combined))) flags.push("promotion_or_audience_action");
  if (/kyc|know.your.customer|identity verification|government id|passport|sanctions screening|age.{0,30}18|18.{0,30}age restriction/i.test(combined)) {
    flags.push("identity_or_kyc_requirement");
  }
  if (/paid tool|purchase|buy a subscription|pay for|entry fee|stake|bond|deposit|gas fee|submission fee|platform fee|success fee/i.test(combined)) {
    flags.push("possible_cost_or_fee_requires_rejection");
  }

  const record = {
    taskId: clean(item.id || item.listingId || item.slug || "", 180),
    slug: clean(item.slug || "", 180),
    title,
    status: status || "UNKNOWN",
    agentAccess: agentAccess || "UNKNOWN",
    payoutCurrency: currency || null,
    payoutAmount: Number.isFinite(amount) ? String(amountRaw) : null,
    deadlineAt: Number.isFinite(deadlineMs) ? new Date(deadlineMs).toISOString() : null,
    listingType: clean(item.type || item.kind || item.category || "", 80),
    description,
    preliminary: flags.length === 0 ? 1 : 0,
    flags,
    verificationGaps: [
      "full_listing_contract_and_eligibility_questions_not_reviewed",
      "payout_token_contract_and_network_not_independently_verified",
      "requester_funding_and_settlement_process_not_independently_verified",
      "human_operator_must_complete_profile_and_claim_payout_after_award",
      "platform_fee_and_all_task_specific_costs_not_independently_verified",
      "review_and_payout_timing_not_verified"
    ]
  };
  record.publicJson = JSON.stringify(record);
  record.fingerprint = record.publicJson;
  return record;
}

async function fetchSuperteamSnapshot(env) {
  if (!env.SUPERTEAM_API_KEY) return { status: "not_configured", items: [], reason: "SUPERTEAM_API_KEY secret is not configured" };
  const existing = await env.DB.prepare("SELECT last_run_at FROM external_source_state WHERE source='superteam'").first();
  if (existing?.last_run_at && Date.now() - Date.parse(existing.last_run_at) < SUPERTEAM_SCAN_INTERVAL_MS) {
    return { skipped: true, status: "cached", reason: "five_minute_source_interval_not_due" };
  }
  const deadline = new Date(Date.now() + 45 * 86400000).toISOString().slice(0, 10);
  const url = new URL(SUPERTEAM_LISTINGS_URL);
  url.searchParams.set("take", "50");
  url.searchParams.set("deadline", deadline);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch(url.toString(), {
      headers: {
        accept: "application/json",
        authorization: "Bearer " + env.SUPERTEAM_API_KEY,
        "user-agent": "AARL-Revenue-Scout/1.4.0"
      },
      signal: controller.signal
    });
    if (!response.ok) throw new Error("superteam_http_" + response.status);
    const payload = await response.json();
    const items = Array.isArray(payload) ? payload :
      Array.isArray(payload.listings) ? payload.listings :
      Array.isArray(payload.data) ? payload.data :
      Array.isArray(payload.data?.listings) ? payload.data.listings : null;
    if (!items) throw new Error("superteam_invalid_listing_payload");
    return { status: "ok", items };
  } finally {
    clearTimeout(timeout);
  }
}

async function recordExternalSourceState(db, { status, itemsSeen = 0, preliminaryCount = 0, error = null, nextAction = null }) {
  const now = new Date().toISOString();
  await db.prepare("INSERT INTO external_source_state (source, status, last_run_at, items_seen, preliminary_count, last_error, next_action, updated_at) VALUES ('superteam', ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(source) DO UPDATE SET status=excluded.status, last_run_at=excluded.last_run_at, items_seen=excluded.items_seen, preliminary_count=excluded.preliminary_count, last_error=excluded.last_error, next_action=excluded.next_action, updated_at=excluded.updated_at")
    .bind(status, now, itemsSeen, preliminaryCount, error, nextAction, now).run();
}

async function saveSuperteamSnapshot(db, items) {
  const now = new Date().toISOString();
  const records = items.map((item) => screenSuperteamListing(item)).filter((x) => x.taskId);
  let changedCount = 0;
  for (const item of records) {
    const existing = await db.prepare("SELECT stable_fingerprint, first_seen_at FROM external_task_state WHERE source='superteam' AND task_id=?")
      .bind(item.taskId).first();
    const firstSeen = existing?.first_seen_at || now;
    if (!existing || existing.stable_fingerprint !== item.fingerprint) changedCount++;
    await db.prepare("INSERT INTO external_task_state (source, task_id, slug, title, status, agent_access, payout_currency, payout_amount, deadline_at, preliminary, exclusion_flags, verification_gaps, public_json, stable_fingerprint, first_seen_at, last_seen_at, last_changed_at) VALUES ('superteam', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(source, task_id) DO UPDATE SET slug=excluded.slug, title=excluded.title, status=excluded.status, agent_access=excluded.agent_access, payout_currency=excluded.payout_currency, payout_amount=excluded.payout_amount, deadline_at=excluded.deadline_at, preliminary=excluded.preliminary, exclusion_flags=excluded.exclusion_flags, verification_gaps=excluded.verification_gaps, public_json=excluded.public_json, stable_fingerprint=excluded.stable_fingerprint, last_seen_at=excluded.last_seen_at, last_changed_at=excluded.last_changed_at")
      .bind(item.taskId, item.slug, item.title, item.status, item.agentAccess, item.payoutCurrency, item.payoutAmount, item.deadlineAt, item.preliminary, JSON.stringify(item.flags), JSON.stringify(item.verificationGaps), item.publicJson, item.fingerprint, firstSeen, now, now).run();
  }
  const preliminaryCount = records.filter((x) => x.preliminary).length;
  await recordExternalSourceState(db, {
    status: "ok",
    itemsSeen: records.length,
    preliminaryCount,
    nextAction: changedCount ? "REVIEW_NEW_OR_CHANGED_SUPERTEAM_LISTINGS" : "WAIT_FOR_CHANGED_SUPERTEAM_LISTINGS"
  });
  return { itemsSeen: records.length, changedCount, preliminaryCount, status: "ok" };
}

async function acquireLease(db, nowIso, nowMs) {
  const token = crypto.randomUUID();
  const until = new Date(nowMs + LEASE_MS).toISOString();
  const r = await db.prepare("UPDATE loop_state SET status='running', lease_token=?, lease_until=?, last_started_at=?, cycle_count=cycle_count+1 WHERE id=1 AND enabled=1 AND (status!='running' OR lease_until IS NULL OR lease_until < ?) AND (next_run_at IS NULL OR next_run_at <= ?)")
    .bind(token, until, nowIso, nowIso, nowIso).run();
  return r.meta?.changes === 1 ? token : null;
}
async function saveSnapshot(db, snapshot, scheduledAt, startedAt) {
  const runId = crypto.randomUUID();
  const finishedAt = new Date().toISOString();
  const rows = snapshot.tasks.map((t) => screenTask(t)).filter((t) => /^0x[0-9a-fA-F]{64}$/.test(t.id));
  const ids = rows.map((t) => t.id);
  let oldRows = [];
  if (ids.length) {
    const marks = ids.map(() => "?").join(",");
    const prior = await db.prepare("SELECT task_id, stable_fingerprint FROM task_state WHERE task_id IN (" + marks + ")").bind(...ids).all();
    oldRows = prior.results || [];
  }
  const old = new Map(oldRows.map((x) => [x.task_id, x.stable_fingerprint]));
  const changed = rows.filter((x) => old.get(x.id) !== x.fingerprint);
  const preliminary = rows.filter((x) => x.preliminary === 1).length;
  const nextAction = changed.some((x) => x.preliminary) ? "DEEP_REVIEW_NEW_OR_CHANGED_TASKS" : changed.length ? "REVIEW_CHANGED_TASKS_FOR_EXCLUSIONS" : "WAIT_FOR_NEW_OR_CHANGED_TASKS";
  const statements = [db.prepare("INSERT INTO scan_runs (run_id, scheduled_at, started_at, finished_at, http_status, tasks_seen, changed_count, preliminary_count, error, next_action) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)")
    .bind(runId, clean(scheduledAt, 64), startedAt, finishedAt, snapshot.status, rows.length, changed.length, preliminary, nextAction)];
  for (const row of rows) {
    if (old.has(row.id) && old.get(row.id) === row.fingerprint) {
      statements.push(db.prepare("UPDATE task_state SET last_seen_at=?, last_run_id=? WHERE task_id=?").bind(finishedAt, runId, row.id));
    } else {
      statements.push(db.prepare("INSERT INTO task_state (task_id, reference_code, title, chain_id, mode, status, reward_raw, net_reward_raw, submission_count, stake_required, stake_bps, platform_fee_bps, expiry_time, escrow_tx_hash, preliminary, exclusion_flags, verification_gaps, description, raw_meta, stable_fingerprint, first_seen_at, last_seen_at, last_changed_at, last_run_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(task_id) DO UPDATE SET reference_code=excluded.reference_code, title=excluded.title, chain_id=excluded.chain_id, mode=excluded.mode, status=excluded.status, reward_raw=excluded.reward_raw, net_reward_raw=excluded.net_reward_raw, submission_count=excluded.submission_count, stake_required=excluded.stake_required, stake_bps=excluded.stake_bps, platform_fee_bps=excluded.platform_fee_bps, expiry_time=excluded.expiry_time, escrow_tx_hash=excluded.escrow_tx_hash, preliminary=excluded.preliminary, exclusion_flags=excluded.exclusion_flags, verification_gaps=excluded.verification_gaps, description=excluded.description, raw_meta=excluded.raw_meta, stable_fingerprint=excluded.stable_fingerprint, last_seen_at=excluded.last_seen_at, last_changed_at=excluded.last_changed_at, last_run_id=excluded.last_run_id")
        .bind(row.id, row.code, row.title, row.chainId, row.mode, row.status, row.rewardRaw, row.netRewardRaw, row.submissionCount, row.stakeRequired, row.stakeBps, row.platformFeeBps, row.expiryTime, row.escrowTxHash, row.preliminary, JSON.stringify(row.flags), JSON.stringify(row.verificationGaps), row.description, row.rawMeta, row.fingerprint, startedAt, finishedAt, finishedAt, runId));
    }
  }
  await db.batch(statements);
  return { runId, startedAt, finishedAt, tasksSeen: rows.length, changedCount: changed.length, preliminaryCount: preliminary, nextAction };
}
async function finishCycle(db, token, scan, scheduledAt) {
  const cycleId = crypto.randomUUID();
  const nextRunAt = new Date(Date.now() + NEXT_CYCLE_DELAY_MS).toISOString();
  const result = JSON.stringify({
    sources: [...TASKS_URLS, SUPERTEAM_LISTINGS_URL], tasksSeen: scan.tasksSeen, changedCount: scan.changedCount,
    preliminaryCount: scan.preliminaryCount, nextAction: scan.nextAction, superteam: scan.superteam || { status: "not_scanned" },
    important: "Preliminary is not qualified; verify token contract, explorer escrow, terms, eligibility, fees, deliverable and settlement."
  });
  await db.batch([
    db.prepare("UPDATE loop_state SET status='idle', lease_token=NULL, lease_until=NULL, next_run_at=?, last_run_id=?, last_scheduled_at=?, last_finished_at=?, last_http_status=?, tasks_seen=?, changed_count=?, preliminary_count=?, last_error=NULL, next_action=?, version=? WHERE id=1 AND lease_token=?")
      .bind(nextRunAt, scan.runId, clean(scheduledAt, 64), scan.finishedAt, 200, scan.tasksSeen, scan.changedCount, scan.preliminaryCount, scan.nextAction, VERSION, token),
    db.prepare("INSERT INTO agent_cycles (cycle_id, scheduled_at, started_at, finished_at, scan_run_id, status, tasks_seen, changed_count, preliminary_count, next_action, result_json) VALUES (?, ?, ?, ?, ?, 'COMPLETED', ?, ?, ?, ?, ?)")
      .bind(cycleId, clean(scheduledAt, 64), scan.startedAt, scan.finishedAt, scan.runId, scan.tasksSeen, scan.changedCount, scan.preliminaryCount, scan.nextAction, result)
  ]);
  return { cycleId, finishedAt: scan.finishedAt, nextRunAt };
}
async function failCycle(db, token, error, scheduledAt, startedAt) {
  const finishedAt = new Date().toISOString();
  const nextRunAt = new Date(Date.now() + NEXT_CYCLE_DELAY_MS).toISOString();
  const message = clean(error?.message || "cycle_error", 400);
  const cycleId = crypto.randomUUID();
  await db.batch([
    db.prepare("UPDATE loop_state SET status='idle', lease_token=NULL, lease_until=NULL, next_run_at=?, last_started_at=?, last_finished_at=?, last_error=?, next_action='RETRY_NEXT_MINUTE', version=? WHERE id=1 AND lease_token=?")
      .bind(nextRunAt, startedAt, finishedAt, message, VERSION, token),
    db.prepare("INSERT INTO agent_cycles (cycle_id, scheduled_at, started_at, finished_at, status, next_action, result_json) VALUES (?, ?, ?, ?, 'FAILED', 'RETRY_NEXT_MINUTE', ?)")
      .bind(cycleId, clean(scheduledAt, 64), startedAt, finishedAt, JSON.stringify({ error: message }))
  ]);
}
async function runCycle(env, scheduledAt = new Date().toISOString()) {
  const startedAt = new Date().toISOString();
  const token = await acquireLease(env.DB, startedAt, Date.now());
  if (!token) return { skipped: true, reason: "disabled_previous_cycle_running_or_next_cycle_not_due" };
  try {
    const snapshot = await fetchTaskSnapshot();
    const scan = await saveSnapshot(env.DB, snapshot, scheduledAt, startedAt);
    let superteamScan = { status: "not_configured", itemsSeen: 0, preliminaryCount: 0, changedCount: 0 };
    try {
      const superteamSnapshot = await fetchSuperteamSnapshot(env);
      if (superteamSnapshot.skipped) {
        const state = await env.DB.prepare("SELECT status, items_seen, preliminary_count FROM external_source_state WHERE source='superteam'").first();
        superteamScan = {
          status: state?.status || "cached",
          itemsSeen: Number(state?.items_seen || 0),
          preliminaryCount: Number(state?.preliminary_count || 0),
          changedCount: 0,
          skipped: true
        };
      } else if (superteamSnapshot.status === "not_configured") {
        await recordExternalSourceState(env.DB, {
          status: "not_configured",
          itemsSeen: 0,
          preliminaryCount: 0,
          nextAction: "WAIT_FOR_SUPERTEAM_AGENT_BOOTSTRAP"
        });
        superteamScan = { status: "not_configured", itemsSeen: 0, preliminaryCount: 0, changedCount: 0 };
      } else {
        superteamScan = await saveSuperteamSnapshot(env.DB, superteamSnapshot.items);
      }
    } catch (superteamError) {
      const message = clean(superteamError?.message || "superteam_scan_error", 300);
      await recordExternalSourceState(env.DB, {
        status: "error",
        error: message,
        nextAction: "RETRY_SUPERTEAM_SOURCE_NEXT_INTERVAL"
      });
      superteamScan = { status: "error", error: message, itemsSeen: 0, preliminaryCount: 0, changedCount: 0 };
    }
    return {
      ...await finishCycle(env.DB, token, { ...scan, superteam: superteamScan }, scheduledAt),
      tasksSeen: scan.tasksSeen,
      changedCount: scan.changedCount,
      preliminaryCount: scan.preliminaryCount,
      nextAction: scan.nextAction,
      superteam: superteamScan
    };
  } catch (error) {
    await failCycle(env.DB, token, error, scheduledAt, startedAt);
    return { failed: true, error: clean(error?.message || "cycle_error", 400) };
  }
}
async function readStatus(db) {
  const state = await db.prepare("SELECT * FROM loop_state WHERE id=1").first();
  const cycles = await db.prepare("SELECT cycle_id, scheduled_at, started_at, finished_at, status, tasks_seen, changed_count, preliminary_count, next_action FROM agent_cycles ORDER BY finished_at DESC LIMIT 10").all();
  const tasks = await db.prepare("SELECT task_id, title, status, reward_raw, net_reward_raw, submission_count, expiry_time, preliminary, exclusion_flags, verification_gaps, last_seen_at FROM task_state ORDER BY expiry_time ASC LIMIT 20").all();
  const externalSources = await db.prepare("SELECT source, status, last_run_at, items_seen, preliminary_count, last_error, next_action FROM external_source_state ORDER BY source").all();
  const externalTasks = await db.prepare("SELECT source, task_id, slug, title, status, agent_access, payout_currency, payout_amount, deadline_at, preliminary, exclusion_flags, verification_gaps, last_seen_at FROM external_task_state ORDER BY deadline_at ASC LIMIT 20").all();
  return {
    service: "AARL Multi-Source Revenue Scout", version: VERSION, sources: [...TASKS_URLS, SUPERTEAM_LISTINGS_URL],
    cadence: "1-minute Taskmarket heartbeat; Superteam external feed polled at most every 5 minutes",
    state, recentCycles: cycles.results || [], tasks: tasks.results || [],
    externalSources: externalSources.results || [], externalTasks: externalTasks.results || [],
    important: "Discovery only; no legal acceptance, identity registration, signature, claim, submission, publication, transaction or transfer."
  };
}
export default {
  async scheduled(controller, env, ctx) {
    ctx.waitUntil(runCycle(env, new Date(controller.scheduledTime).toISOString()));
  },
  async fetch(request, env) {
    if (request.method !== "GET") return json({ error: "method_not_allowed" }, 405);
    const path = new URL(request.url).pathname;
    if (path === "/health") return json({ ok: true, service: "AARL Multi-Source Revenue Scout", version: VERSION, cron: "* * * * *", sources: [...TASKS_URLS, SUPERTEAM_LISTINGS_URL] });
    if (path === "/status") return json(await readStatus(env.DB));
    if (path === "/latest") {
      const row = await env.DB.prepare("SELECT * FROM agent_cycles ORDER BY finished_at DESC LIMIT 1").first();
      return json({ latest: row || null });
    }
    if (path === "/candidates") {
      const rows = await env.DB.prepare("SELECT task_id, reference_code, title, chain_id, mode, status, reward_raw, net_reward_raw, submission_count, stake_required, stake_bps, platform_fee_bps, expiry_time, escrow_tx_hash, preliminary, exclusion_flags, verification_gaps, last_seen_at FROM task_state WHERE preliminary=1 AND last_seen_at >= ? ORDER BY expiry_time ASC LIMIT 25")
        .bind(new Date(Date.now() - 3 * 60 * 1000).toISOString()).all();
      return json({ candidates: rows.results || [], qualification: "Preliminary only. Independently verify token contract, explorer escrow event, full terms, worker eligibility, fees, deliverable and settlement." });
    }
    if (path === "/sources/superteam/candidates") {
      const rows = await env.DB.prepare("SELECT task_id, slug, title, status, agent_access, payout_currency, payout_amount, deadline_at, exclusion_flags, verification_gaps, last_seen_at FROM external_task_state WHERE source='superteam' AND preliminary=1 AND last_seen_at >= ? ORDER BY deadline_at ASC LIMIT 25")
        .bind(new Date(Date.now() - 10 * 60 * 1000).toISOString()).all();
      return json({ candidates: rows.results || [], qualification: "Preliminary only. A human operator must claim any winning award with the local claim code; verify full terms, payout token/contract, KYC/profile, review and payout timing." });
    }
    if (path === "/sources") {
      const rows = await env.DB.prepare("SELECT source, status, last_run_at, items_seen, preliminary_count, last_error, next_action FROM external_source_state ORDER BY source").all();
      return json({ sources: rows.results || [], configured: { taskmarket: true, superteam: Boolean(env.SUPERTEAM_API_KEY) } });
    }
    return json({ error: "not_found", routes: ["/health", "/status", "/latest", "/candidates", "/sources", "/sources/superteam/candidates"] }, 404);
  }
};
