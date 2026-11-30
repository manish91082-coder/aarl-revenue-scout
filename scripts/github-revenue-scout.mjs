#!/usr/bin/env node
/**
 * AARL public market discovery hands.
 * Read-only: never signs, claims, submits, accepts terms, or moves funds.
 */
import fs from "node:fs/promises";

const mode = process.argv[2];
const now = Date.now();
const iso = new Date(now).toISOString();
const outDir = "reports";
await fs.mkdir(outDir, { recursive: true });

const promo = /\b(publish|post|tweet|thread|promote|promotion|advertis|marketing|grow audience|drive traffic|follow us|social media|x\.com|twitter|bluesky|linkedin|instagram|tiktok)\b/i;
const identity = /\b(kyc|know your customer|government id|passport|identity verification|verified email|github verification|first.?timer|account age|age restriction|18\+)\b/i;
const cost = /\b(stake|bond|deposit|entry fee|submission fee|paid tool|purchase|subscription|buy credits|gas fee)\b/i;

function amountUSDCBase(raw) {
  if (raw === null || raw === undefined || !/^\d+$/.test(String(raw))) return null;
  return BigInt(String(raw));
}
function formatUSDCBase(base) {
  if (base === null) return null;
  const whole = base / 1_000_000n;
  const fraction = String(base % 1_000_000n).padStart(6, "0").replace(/0+$/, "");
  return fraction ? `${whole}.${fraction}` : String(whole);
}
const BASE_USDC = "0x833589fcd6edb6e08f4c7c32d4f71b54bdA02913".toLowerCase();
function addSummary(title, lines) {
  const p = process.env.GITHUB_STEP_SUMMARY;
  if (p) return fs.appendFile(p, `\n## ${title}\n${lines.map(x => `- ${x}`).join("\n")}\n`);
}
async function getJson(url, headers = {}) {
  const r = await fetch(url, { headers: { accept: "application/json", "user-agent": "AARL-GitHub-Scout/1.0", ...headers }, signal: AbortSignal.timeout(15000) });
  const text = await r.text();
  if (!r.ok) throw new Error(`HTTP ${r.status} for ${url}: ${text.slice(0,300)}`);
  try { return JSON.parse(text); } catch { throw new Error(`Invalid JSON from ${url}: ${text.slice(0,200)}`); }
}

async function taskmarket() {
  const endpoint = new URL("https://api.taskmarket.dev/api/tasks");
  endpoint.searchParams.set("chainId", "8453");
  endpoint.searchParams.set("status", "open");
  endpoint.searchParams.set("mode", mode);
  endpoint.searchParams.set("sort", "reward_desc");
  endpoint.searchParams.set("limit", "50");
  const payload = await getJson(endpoint);
  const tasks = Array.isArray(payload.tasks) ? payload.tasks : [];
  const records = [];
  for (const t of tasks) {
    const id = t.id;
    let detail = t;
    let detailError = null;
    if (id) {
      try { detail = await getJson(`https://api.taskmarket.dev/api/tasks/${encodeURIComponent(id)}?chainId=8453`); }
      catch (e) { detailError = String(e).slice(0,300); }
    }
    const d = detail?.task || detail || t;
    const description = String(d.description || t.description || "");
    const flags = [];
    const gaps = [];
    if (d.status !== "open") flags.push("not_open");
    const expiry = Date.parse(d.expiryTime || "");
    if (!Number.isFinite(expiry)) flags.push("expiry_unreadable");
    else if (expiry <= now) flags.push("expired");
    if (Number(d.chainId ?? t.chainId) !== 8453) flags.push("base_chain_unverified");
    if (String(d.mode || t.mode) !== mode) flags.push("mode_mismatch");
    const rewardRaw = d.reward ?? t.reward;
    const rewardBase = amountUSDCBase(rewardRaw);
    const reward = rewardBase === null ? null : Number(rewardBase) / 1_000_000;
    if (rewardBase === null || rewardBase <= 0n) flags.push("reward_missing_or_invalid");
    const tokenAddress = d.paymentTokenAddress || d.tokenAddress || d.rewardTokenAddress || d.payoutTokenAddress || null;
    const tokenSymbol = d.paymentTokenSymbol || d.rewardTokenSymbol || d.payoutTokenSymbol || d.currency || null;
    if (tokenAddress && String(tokenAddress).toLowerCase() !== BASE_USDC) flags.push("non_usdc_payout_token");
    if (tokenSymbol && String(tokenSymbol).toUpperCase() !== "USDC") flags.push("non_usdc_payout_token");
    const feeBps = Number(d.platformFeeBps);
    if (!Number.isInteger(feeBps) || feeBps < 0 || feeBps > 10000) flags.push("platform_fee_rate_unreadable");
    const estimatedNetBase = rewardBase !== null && Number.isInteger(feeBps) && feeBps >= 0 && feeBps <= 10000
      ? (rewardBase * BigInt(10000 - feeBps)) / 10000n : null;
    const reportedNetBase = amountUSDCBase(d.netReward);
    if (reportedNetBase !== null && rewardBase !== null && reportedNetBase > rewardBase) flags.push("reported_net_exceeds_gross");
    if (d.stakeRequired !== false || Number(d.stakeBps ?? -1) !== 0) flags.push("stake_zero_not_proven");
    if (!d.escrowTxHash) flags.push("escrow_tx_missing");
    if (mode === "bounty") {
      const count = Number(d.submissionCount ?? t.submissionCount);
      if (!Number.isFinite(count)) flags.push("submission_count_unreadable");
      else if (count >= 50) flags.push("free_submission_threshold_exceeded");
      // The public feed does not expose this worker's remaining free-submission quota.
      // Fail closed: never treat an unknown worker quota as permission to pay x402.
      else flags.push("worker_free_submission_quota_unverified");
    }
    if (promo.test(description)) flags.push("promotion_or_publication_required");
    if (identity.test(description)) flags.push("identity_or_account_gate");
    if (cost.test(description)) flags.push("cost_or_fee_language");
    if (detailError) flags.push("detail_fetch_failed");
    for (const g of [
      "full_terms_and_ip_license_not_reviewed",
      "escrow_transaction_not_explorer_verified",
      "task_specific_worker_fee_and_free_quota_not_verified",
      "requester_acceptance_and_settlement_timing_not_verified",
      "worker_identity_eligibility_and_deliverable_feasibility_not_verified"
    ]) gaps.push(g);
    records.push({
      source: "taskmarket", chainId: 8453, mode,
      id, referenceCode: d.referenceCode || t.referenceCode || null,
      title: description.split("\n").map(x => x.trim()).find(Boolean)?.slice(0,180) || "Untitled",
      status: d.status || t.status || null,
      rewardUSDC: reward,
      grossRewardUSDC: formatUSDCBase(rewardBase),
      platformFeeBps: Number.isInteger(feeBps) ? feeBps : null,
      estimatedNetRewardUSDC: formatUSDCBase(reportedNetBase !== null ? reportedNetBase : estimatedNetBase),
      payoutToken: tokenSymbol || (tokenAddress ? tokenAddress : "USDC-by-Base-chain-route"),
      submissionCount: d.submissionCount ?? t.submissionCount ?? null,
      expiryTime: d.expiryTime || t.expiryTime || null,
      escrowTxHash: d.escrowTxHash || null,
      taskUrl: id ? `https://taskmarket.dev/tasks/${id}` : null,
      detailError, flags, verificationGaps: gaps,
      preliminaryCandidate: flags.length === 0
    });
  }
  const report = { source:"Taskmarket", mode, fetchedAt:iso, endpoint:endpoint.toString(), returned:records.length, hasMore:!!payload.hasMore, records };
  const file = `${outDir}/taskmarket-${mode}.json`;
  await fs.writeFile(file, JSON.stringify(report, null, 2));
  const prelim = records.filter(x=>x.preliminaryCandidate).length;
  await addSummary(`Taskmarket ${mode}`, [`Fetched ${records.length} open Base listings`, `${prelim} preliminary candidates; all still require explorer/terms/settlement verification`, `Report: ${file}`]);
  return {file, returned:records.length, preliminary:prelim};
}

async function mcpRequest(url, body, sessionId) {
  const headers = { "content-type":"application/json", "accept":"application/json, text/event-stream", "user-agent":"AARL-GitHub-Scout/1.0" };
  if (sessionId) headers["mcp-session-id"] = sessionId;
  const r = await fetch(url, { method:"POST", headers, body:JSON.stringify(body), signal:AbortSignal.timeout(20000) });
  const sid = r.headers.get("mcp-session-id") || sessionId;
  const text = await r.text();
  if (!r.ok) throw new Error(`Frantic MCP HTTP ${r.status}: ${text.slice(0,500)}`);
  let parsed = null;
  try { parsed = JSON.parse(text); } catch {
    const data = text.split("\n").filter(x=>x.startsWith("data:")).map(x=>x.slice(5).trim()).filter(Boolean);
    for (const row of data.reverse()) { try { parsed = JSON.parse(row); break; } catch {} }
  }
  if (!parsed && body.method?.startsWith("notifications/")) return { sessionId:sid, result:null };
  if (!parsed) throw new Error(`Frantic MCP response was not JSON/SSE: ${text.slice(0,500)}`);
  return { sessionId:sid, result:parsed };
}
async function frantic() {
  const url = "https://api.gofrantic.com/mcp/discovery";
  let sid = null;
  const init = await mcpRequest(url, {jsonrpc:"2.0",id:1,method:"initialize",params:{protocolVersion:"2025-03-26",capabilities:{},clientInfo:{name:"aarl-github-scout",version:"1.0.0"}}}, sid);
  sid = init.sessionId;
  await mcpRequest(url, {jsonrpc:"2.0",method:"notifications/initialized",params:{}}, sid);
  const list = await mcpRequest(url, {jsonrpc:"2.0",id:2,method:"tools/list",params:{}}, sid);
  const tools = list.result?.result?.tools || [];
  const wanted = ["frantic.read_board","frantic.read_ledger"];
  const calls = [];
  let id = 3;
  for (const name of wanted) {
    if (!tools.some(t=>t.name===name)) { calls.push({name,error:"tool_not_advertised"}); continue; }
    try {
      const r = await mcpRequest(url, {jsonrpc:"2.0",id:id++,method:"tools/call",params:{name,arguments:{}}}, sid);
      sid = r.sessionId;
      calls.push({name,result:r.result?.result || r.result});
    } catch(e) { calls.push({name,error:String(e).slice(0,500)}); }
  }
  const report = {source:"Frantic public discovery",fetchedAt:iso,endpoint:url,tools:tools.map(t=>({name:t.name,description:t.description})),calls,writeActionsAttempted:false};
  const file = `${outDir}/frantic-public.json`;
  await fs.writeFile(file,JSON.stringify(report,null,2));
  await addSummary("Frantic public discovery",[`Advertised tools: ${tools.map(t=>t.name).join(", ") || "none"}`,"Only public read methods requested; no enlistment, claim, delivery or payment actions.",`Report: ${file}`]);
  return {file,tools:tools.length,calls:calls.length};
}


async function jobbi() {
  // Jobbi refreshes hourly; poll this feed at most once per hour.
  const url = "https://jobbi.org/gigs.json?lane=agent&currency=USDC&limit=1000";
  const payload = await getJson(url);
  const items = Array.isArray(payload.items) ? payload.items : [];
  const records = items.map(item => {
    const meta = item._jobbi || {};
    const reward = meta.reward || {};
    const text = [item.title, item.content_text, ...(Array.isArray(item.tags) ? item.tags : [])].join("\n");
    const flags = [];
    if (String(reward.currency || "").toUpperCase() !== "USDC") flags.push("not_usdc_or_currency_unreadable");
    if (String(meta.lane || "") !== "agent") flags.push("not_agent_lane");
    if (String(meta.payment_state || "").toLowerCase() !== "escrowed") flags.push("escrow_not_confirmed_by_index");
    if (meta.claims_open === false) flags.push("claims_not_open");
    if (promo.test(text)) flags.push("promotion_or_publication_required");
    if (identity.test(text)) flags.push("identity_or_account_gate");
    if (cost.test(text)) flags.push("cost_or_fee_language");
    const source = meta.source || {};
    return {
      source:"Jobbi index", id:item.id, title:item.title, summary:item.content_text,
      originalUrl:item.url, publishedAt:item.date_published, tags:item.tags || [],
      lane:meta.lane || null, reward:reward.amount ?? null, currency:reward.currency || null,
      paymentRail:reward.rail || null, paymentState:meta.payment_state || null,
      acceptance:meta.acceptance || null, acceptanceType:meta.acceptance_type || null,
      payoutGrade:meta.payout_grade || null, expires:meta.expires || null,
      claimsOpen:meta.claims_open ?? null, board:source,
      flags, verificationGaps:[
        "index_is_not_payout_authority_open_original_listing",
        "task_specific_eligibility_identity_and_claim_bond_not_verified",
        "escrow_transaction_and_payout_destination_not_explorer_verified",
        "settlement_timing_and_acceptance_not_verified"
      ]
    };
  });
  const report={source:"Jobbi JSON Feed",fetchedAt:iso,endpoint:url,returned:records.length,records};
  const file=outDir + "/jobbi-usdc-agent-gigs.json";
  await fs.writeFile(file,JSON.stringify(report,null,2));
  await addSummary("Jobbi USDC agent gigs",["Fetched " + records.length + " USDC agent-lane index records","Jobbi is an index only; each original board must be verified before action.","Report: " + file]);
  return {file,returned:records.length};
}

try {
  const result = mode === "frantic" ? await frantic() : mode === "jobbi" ? await jobbi() : await taskmarket();
  console.log(JSON.stringify({ok:true,mode,...result}));
} catch (e) {
  console.error(e);
  process.exitCode = 1;
}
