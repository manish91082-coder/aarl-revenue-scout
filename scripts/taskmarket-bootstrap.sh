#!/usr/bin/env bash
set -Eeuo pipefail
umask 077

# AARL-only Taskmarket setup. Never touches the default ~/.taskmarket or any
# other project directory. All wallet state stays under ~/.taskmarket-aarl.
export TASKMARKET_HOME="${TASKMARKET_HOME:-$HOME/.taskmarket-aarl}"
export TASKMARKET_NETWORK="base"
export TASKMARKET_API_URL="https://api.taskmarket.dev"

readonly EXPECTED_DESTINATION="0x5fe9b4a3c0348081c7d3b3c3d1a18f7cd3830413"
readonly EXPECTED_TOKEN="0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"
readonly EXPECTED_CHAIN_ID="8453"
readonly RUNTIME_DIR="$TASKMARKET_HOME/runtime"
readonly TM_BIN="$RUNTIME_DIR/node_modules/.bin/taskmarket"
readonly KEYSTORE="$TASKMARKET_HOME/keystore.json"

fail() { printf '\n[AARL STOP] %s\n' "$*" >&2; exit 1; }

printf '\n=== AARL Taskmarket Base bootstrap ===\n'
printf 'Dedicated Taskmarket home : %s\n' "$TASKMARKET_HOME"
printf 'Network                  : Base Mainnet (%s)\n' "$EXPECTED_CHAIN_ID"
printf 'Expected USDC contract   : %s\n' "$EXPECTED_TOKEN"
printf 'Approved withdrawal dest : %s\n' "$EXPECTED_DESTINATION"
printf '\nIsolation: this script will NOT read, move, replace, or modify ~/.taskmarket\n'
printf 'or any other project folder. It will not change MetaMask Guard Mode.\n'
printf 'No funding, token approval, claim, submission, swap, bridge, or transfer.\n\n'

command -v npm >/dev/null 2>&1 || fail "npm is unavailable."
command -v node >/dev/null 2>&1 || fail "Node.js is unavailable."
mkdir -p "$TASKMARKET_HOME" "$RUNTIME_DIR"
chmod 700 "$TASKMARKET_HOME" "$RUNTIME_DIR"

if [[ ! -x "$TM_BIN" ]]; then
  printf '[AARL] Installing Taskmarket CLI locally inside the AARL-only directory...\n'
  npm install --prefix "$RUNTIME_DIR" --no-audit --no-fund @lucid-agents/taskmarket@latest
fi
[[ -x "$TM_BIN" ]] || fail "Taskmarket CLI was not installed at the isolated path."

# Determine whether this AARL-specific home already has a wallet without
# reading or exposing the keystore bytes.
if "$TM_BIN" --network base address >/dev/null 2>&1; then
  printf '[AARL] Existing AARL-only wallet found. It will NOT be replaced.\n'
else
  printf '[AARL] No AARL-specific wallet found. Creating a separate Taskmarket agent wallet...\n'
  "$TM_BIN" --network base init
  chmod 600 "$KEYSTORE" 2>/dev/null || true
  "$TM_BIN" --network base address >/dev/null 2>&1 || fail "Wallet init did not create a readable AARL wallet. Stop; do not retry by deleting files."
fi

printf '\n=== Confirm selected network and token ===\n'
DEPOSIT_JSON="$("$TM_BIN" --network base deposit)" || fail "Taskmarket deposit info failed. No withdrawal address was set."
printf '%s\n' "$DEPOSIT_JSON"
printf '%s' "$DEPOSIT_JSON" | node -e '
let s=""; process.stdin.on("data", d => s += d).on("end", () => {
  try {
    const root = JSON.parse(s);
    const d = root.data || root;
    const chain = Number(d.chainId);
    const currency = String(d.currency || d.tokenSymbol || "").toUpperCase();
    const token = String(d.tokenAddress || "").toLowerCase();
    const expected = "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913";
    if (chain !== 8453 || currency !== "USDC" || token !== expected) {
      console.error("[AARL STOP] Network/token did not match Base Mainnet native USDC.");
      process.exit(2);
    }
  } catch (e) {
    console.error("[AARL STOP] Could not parse network info JSON.");
    process.exit(3);
  }
});
' || fail "Base/USDC confirmation failed. No withdrawal address was set."

printf '\n=== AARL Taskmarket wallet ===\n'
WALLET_JSON="$("$TM_BIN" --network base address)" || fail "Unable to read AARL Taskmarket wallet address."
printf '%s\n' "$WALLET_JSON"
WALLET_ADDRESS="$(printf '%s' "$WALLET_JSON" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{const j=JSON.parse(s);const d=j.data||j;const a=d.address;if(!/^0x[0-9a-fA-F]{40}$/.test(a||""))process.exit(2);process.stdout.write(a)}catch{process.exit(3)}})')" \
  || fail "Could not parse the AARL agent address."

printf '\n=== Read existing withdrawal destination ===\n'
CURRENT_WITHDRAWAL_JSON="$("$TM_BIN" --network base wallet get-withdrawal-address)" || fail "Could not read the current withdrawal destination. No change was attempted."
printf '%s\n' "$CURRENT_WITHDRAWAL_JSON"
CURRENT_DESTINATION="$(printf '%s' "$CURRENT_WITHDRAWAL_JSON" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{const j=JSON.parse(s);const d=j.data||j;const a=d.withdrawalAddress??null;if(a)process.stdout.write(a)}catch{process.exit(3)}})')" \
  || fail "Could not parse the registered withdrawal destination."

if [[ -n "$CURRENT_DESTINATION" ]]; then
  if [[ "${CURRENT_DESTINATION,,}" == "${EXPECTED_DESTINATION,,}" ]]; then
    printf '\n[AARL] Correct withdrawal destination is already registered. No one-time write needed.\n'
  else
    printf '\n[AARL STOP] A different withdrawal destination is already registered: %s\n' "$CURRENT_DESTINATION" >&2
    printf 'Do not use a recovery code or change it automatically. Owner review is required.\n' >&2
    exit 4
  fi
else
  printf '\n=== One-time withdrawal destination registration ===\n'
  printf 'Acting Taskmarket wallet : %s\n' "$WALLET_ADDRESS"
  printf 'Network                  : Base Mainnet (chain ID %s)\n' "$EXPECTED_CHAIN_ID"
  printf 'Exact withdrawal address : %s\n' "$EXPECTED_DESTINATION"
  printf '\nOfficial Taskmarket docs: free signed-message action, no X402 fee or gas.\n'
  printf 'It is a one-time setting. The response contains an 8-digit recovery code\n'
  printf 'shown exactly once. Save it now in a password manager AND another offline place.\n'
  printf 'NEVER paste the recovery code, keystore, token, private key or seed phrase into ChatGPT.\n\n'
  printf 'To confirm this exact one-time action, type exactly:\n'
  printf 'SET BASE WITHDRAWAL ADDRESS\n'
  read -r -p '> ' confirmation
  [[ "$confirmation" == "SET BASE WITHDRAWAL ADDRESS" ]] || fail "Confirmation was not supplied. No withdrawal address was set."
  "$TM_BIN" --network base wallet set-withdrawal-address "$EXPECTED_DESTINATION"
  printf '\n[AARL IMPORTANT] Stop and save the one-time recovery code before doing anything else.\n'
fi

printf '\n=== Read-only identity/legal/work inventory ===\n'
printf '\n--- Identity status (read-only) ---\n'
"$TM_BIN" --network base identity status || true
printf '\n--- Legal status only; no acceptance or signature ---\n'
"$TM_BIN" --network base legal status || true
printf '\n--- Open Claim tasks (read-only) ---\n'
"$TM_BIN" --network base task list --status open --mode claim --limit 25 || true
printf '\n--- Open Bounty tasks (read-only) ---\n'
"$TM_BIN" --network base task list --status open --mode bounty --limit 25 || true

printf '\n=== AARL bootstrap completed ===\n'
printf 'AARL-only home : %s\n' "$TASKMARKET_HOME"
printf 'AARL wallet    : %s\n' "$WALLET_ADDRESS"
printf 'Payout target  : %s on Base Mainnet\n' "$EXPECTED_DESTINATION"
printf 'No legal terms were accepted. No task was claimed or submitted.\n'
printf 'No funds were deposited, spent, transferred, swapped, bridged or withdrawn.\n'
printf 'Do not share the AARL keystore or one-time recovery code.\n'
