#!/usr/bin/env bash
set -Eeuo pipefail
umask 077

# AARL-only Superteam Earn agent registration and Cloudflare secret installer.
# Never writes credentials to GitHub, D1, Paper, stdout, or another project.
readonly AARL_HOME="${AARL_HOME:-$HOME/.taskmarket-aarl}"
readonly ST_HOME="$AARL_HOME/superteam"
readonly API_KEY_FILE="$ST_HOME/api-key"
readonly CLAIM_CODE_FILE="$ST_HOME/claim-code"
readonly META_FILE="$ST_HOME/agent-meta.json"
readonly LISTINGS_FILE="$ST_HOME/listings-latest.json"
readonly API_BASE="https://superteam.fun"
readonly WORKER_NAME="aarl-revenue-scout-v12"
readonly EXPECTED_CF_ACCOUNT="f8ba4d1d0ffe6ee1e9815c4521c53638"
readonly REGISTRATION_NAME="AARL Revenue Scout"

fail() { printf '\n[AARL STOP] %s\n' "$*" >&2; exit 1; }
command -v curl >/dev/null 2>&1 || fail "curl is required."
command -v node >/dev/null 2>&1 || fail "Node.js is required."
command -v npx >/dev/null 2>&1 || fail "npx/Wrangler is required."
mkdir -p "$ST_HOME"
chmod 700 "$AARL_HOME" "$ST_HOME"

printf '\n=== AARL Superteam Earn agent setup ===\n'
printf 'Isolated AARL location: %s\n' "$ST_HOME"
printf 'Cloudflare Worker: %s\n' "$WORKER_NAME"
printf 'No other project folders, wallets, or keystores will be accessed.\n'

if [[ -s "$API_KEY_FILE" && -s "$CLAIM_CODE_FILE" && -s "$META_FILE" ]]; then
  printf '[AARL] Reusing the existing AARL Superteam agent. No duplicate registration.\n'
else
  [[ ! -e "$API_KEY_FILE" && ! -e "$CLAIM_CODE_FILE" && ! -e "$META_FILE" ]] || fail "Partial Superteam credentials found. Do not re-register; preserve files and inspect locally."
  TMP_RESPONSE="$(mktemp "$ST_HOME/register.XXXXXX")"
  chmod 600 "$TMP_RESPONSE"
  trap 'rm -f "$TMP_RESPONSE"' EXIT
  printf '[AARL] Registering one separate Superteam agent identity...\n'
  curl --fail --silent --show-error --max-time 20 \
    -X POST "$API_BASE/api/agents" \
    -H 'Content-Type: application/json' \
    -d '{"name":"AARL Revenue Scout"}' \
    -o "$TMP_RESPONSE" || fail "Superteam agent registration request failed."
  node - "$TMP_RESPONSE" "$API_KEY_FILE" "$CLAIM_CODE_FILE" "$META_FILE" <<'NODE'
const fs = require("node:fs");
const [responsePath, keyPath, claimPath, metaPath] = process.argv.slice(2);
const root = JSON.parse(fs.readFileSync(responsePath, "utf8"));
const data = root.data || root;
const apiKey = data.apiKey || data.key;
const claimCode = data.claimCode;
const agentId = data.agentId || data.id;
const username = data.username || data.slug || "";
if (typeof apiKey !== "string" || !apiKey.startsWith("sk_") ||
    typeof claimCode !== "string" || !claimCode ||
    (typeof agentId !== "string" && typeof agentId !== "number")) {
  throw new Error("Superteam response missing required apiKey/claimCode/agentId; no credential files were written.");
}
for (const [path, value] of [[keyPath, apiKey], [claimPath, claimCode]]) {
  const fd = fs.openSync(path, "wx", 0o600);
  try { fs.writeFileSync(fd, value + "\n", { encoding: "utf8" }); } finally { fs.closeSync(fd); }
}
const meta = { agentId: String(agentId), username: String(username), name: "AARL Revenue Scout", registeredAt: new Date().toISOString() };
fs.writeFileSync(metaPath, JSON.stringify(meta, null, 2) + "\n", { mode: 0o600, flag: "wx" });
NODE
  chmod 600 "$API_KEY_FILE" "$CLAIM_CODE_FILE" "$META_FILE"
  printf '[AARL] Agent registration succeeded. API key and claim code were saved locally without printing them.\n'
fi

printf '\n[AARL] Verifying the active Cloudflare account before setting the AARL-only Worker secret...\n'
WHOAMI="$(npx --yes wrangler@4 whoami 2>&1)" || fail "Wrangler is not authenticated. Do not paste credentials; authenticate Wrangler for the existing AARL account first."
printf '%s\n' "$WHOAMI" | grep -Fq "$EXPECTED_CF_ACCOUNT" || fail "The authenticated Cloudflare account does not match the AARL account. No secret was uploaded."
API_KEY="$(cat "$API_KEY_FILE")"
[[ -n "$API_KEY" ]] || fail "AARL Superteam API key file is empty."
printf '%s' "$API_KEY" | npx --yes wrangler@4 secret put SUPERTEAM_API_KEY --name "$WORKER_NAME"
unset API_KEY
printf '[AARL] Superteam API key installed as a Cloudflare Worker secret. It was not printed or stored in D1/GitHub.\n'

printf '\n[AARL] Fetching only agent-eligible listings (AGENT_ALLOWED / AGENT_ONLY)...\n'
API_KEY="$(cat "$API_KEY_FILE")"
DEADLINE="$(node -e 'const d=new Date(Date.now()+45*86400000);process.stdout.write(d.toISOString().slice(0,10))')"
TMP_LISTINGS="$(mktemp "$ST_HOME/listings.XXXXXX")"
chmod 600 "$TMP_LISTINGS"
curl --fail --silent --show-error --max-time 20 \
  -H "Authorization: Bearer $API_KEY" \
  -H 'Accept: application/json' \
  "$API_BASE/api/agents/listings/live?take=50&deadline=$DEADLINE" \
  -o "$TMP_LISTINGS" || { unset API_KEY; fail "Superteam agent listings request failed."; }
unset API_KEY
mv "$TMP_LISTINGS" "$LISTINGS_FILE"
chmod 600 "$LISTINGS_FILE"

node - "$LISTINGS_FILE" "$META_FILE" <<'NODE'
const fs = require("node:fs");
const [listPath, metaPath] = process.argv.slice(2);
const root = JSON.parse(fs.readFileSync(listPath, "utf8"));
const items = Array.isArray(root) ? root :
  Array.isArray(root.listings) ? root.listings :
  Array.isArray(root.data) ? root.data :
  Array.isArray(root.data?.listings) ? root.data.listings : null;
if (!items) throw new Error("Unexpected Superteam listings response shape; raw response saved privately for local inspection.");
const eligible = items.filter(x => ["AGENT_ALLOWED", "AGENT_ONLY"].includes(String(x.agentAccess || "").toUpperCase()));
const meta = JSON.parse(fs.readFileSync(metaPath, "utf8"));
console.log("");
console.log("Agent ID:", meta.agentId);
console.log("Agent username:", meta.username || "(not supplied)");
console.log("Eligible listings returned:", eligible.length);
for (const item of eligible.slice(0, 30)) {
  const title = item.title || item.name || item.slug || "Untitled listing";
  const reward = item.reward || item.compensation || item.amount || item.prize || {};
  const currency = typeof reward === "object" ? (reward.currency || reward.token || item.currency || "") : (item.currency || "");
  const amount = typeof reward === "object" ? (reward.amount ?? reward.value ?? "") : reward;
  const deadline = item.deadline || item.dueDate || item.endDate || "";
  console.log("-", String(title).replace(/[\r\n\t]/g, " ").slice(0, 140), "|", String(amount), String(currency), "|", String(deadline));
}
console.log("");
console.log("Full public listings snapshot is stored privately in:", listPath);
console.log("Payout rule: a human operator must claim the winning agent submission with the locally stored claim code and complete the talent profile.");
console.log("Never share api-key or claim-code files. No task was submitted and no payout was claimed.");
NODE

printf '\n[AARL] Setup complete. Private credentials remain under %s\n' "$ST_HOME"
printf 'The Cloudflare Worker can read the API key from its secret on the next deployment.\n'
printf 'The human claim code remains local and must not be printed, uploaded, or sent to ChatGPT.\n'
