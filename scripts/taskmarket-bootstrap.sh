#!/usr/bin/env bash
set -Eeuo pipefail

# AARL-only Taskmarket bootstrap. It uses a dedicated home so no other project's
# Taskmarket wallet/keystore is read, changed, or overwritten.
export TASKMARKET_HOME="${TASKMARKET_HOME:-$HOME/.taskmarket-aarl}"
export TASKMARKET_NETWORK="base"
export TASKMARKET_API_URL="https://api.taskmarket.dev"

readonly EXPECTED_DESTINATION="0x5fe9b4a3c0348081c7d3b3c3d1a18f7cd3830413"
readonly EXPECTED_USDC="0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"
readonly EXPECTED_CHAIN_ID="8453"
readonly KEYSTORE="$TASKMARKET_HOME/keystore.json"

fail() { printf '\n[AARL STOP] %s\n' "$*" >&2; exit 1; }

printf '\n=== AARL Taskmarket Base bootstrap (isolated home) ===\n'
printf 'Taskmarket home: %s\n' "$TASKMARKET_HOME"
printf 'Network: Base Mainnet (chain ID %s)\n' "$EXPECTED_CHAIN_ID"
printf 'USDC contract: %s\n' "$EXPECTED_USDC"
printf 'Withdrawal destination: %s\n' "$EXPECTED_DESTINATION"
printf '\nThis script will NOT read or modify ~/.taskmarket or any other project home.\n'
printf 'It will not fund the wallet, accept legal terms, claim tasks, submit work,\n'
printf 'publish content, approve tokens, transfer funds, or change MetaMask Guard Mode.\n\n'

command -v npm >/dev/null 2>&1 || fail "npm is unavailable in this Cloud Shell."
if ! command -v taskmarket >/dev/null 2>&1; then
  printf '[AARL] Installing the official Taskmarket CLI...\n'
  npm install --global @lucid-agents/taskmarket@latest
fi
command -v taskmarket >/dev/null 2>&1 || fail "Taskmarket CLI installation did not produce the taskmarket command."

mkdir -p "$TASKMARKET_HOME"
chmod 700 "$TASKMARKET_HOME"

if [[ -s "$KEYSTORE" ]]; then
  printf '[AARL] An AARL-specific keystore already exists. It will NOT be replaced.\n'
  printf '[AARL] Reading its current wallet and registered withdrawal destination...\n'
  taskmarket --network base address
  taskmarket --network base deposit
  taskmarket --network base wallet get-withdrawal-address
  printf '\n[AARL] Existing-wallet inspection only. No one-time address setting was attempted.\n'
else
  printf '[AARL] Creating a NEW Taskmarket agent wallet inside the dedicated AARL home...\n'
  taskmarket --network base init
  [[ -s "$KEYSTORE" ]] || fail "Taskmarket init returned without the expected AARL keystore."
  chmod 600 "$KEYSTORE"

  printf '\n[AARL] Confirming that this wallet is on Base Mainnet and uses native USDC...\n'
  deposit_json="$(taskmarket --network base deposit)"
  printf '%s\n' "$deposit_json"
  printf '%s' "$deposit_json" | node -e '
    let s="";
    process.stdin.on("data",d=>s+=d).on("end",()=>{
      try {
        const j=JSON.parse(s); const d=j.data||j;
        const contract=String(d.usdcContract||"").toLowerCase();
        const expected="0x833589fc6edb6e08f4c7c32d4f71b54bda02913";
        if(Number(d.chainId)!==8453 || contract!==expected) {
          console.error("[AARL STOP] Base chain/USDC contract mismatch.");
          process.exit(2);
        }
      } catch(e) {
        console.error("[AARL STOP] Could not parse Taskmarket network confirmation.");
        process.exit(3);
      }
    });
  ' || fail "Network confirmation did not match Base Mainnet USDC. No withdrawal destination was set."

  wallet_json="$(taskmarket --network base address)"
  wallet_address="$(printf '%s' "$wallet_json" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{const j=JSON.parse(s);const a=j.data?.address||j.address;if(!/^0x[0-9a-fA-F]{40}$/.test(a||""))process.exit(2);process.stdout.write(a)}catch{process.exit(3)}})')" \
    || fail "Could not read the new AARL Taskmarket wallet address."

  printf '\n[AARL] One-time withdrawal destination registration\n'
  printf 'Acting Taskmarket wallet: %s\n' "$wallet_address"
  printf 'Network: Base Mainnet (8453)\n'
  printf 'Exact destination: %s\n' "$EXPECTED_DESTINATION"
  printf '\nThis is a free signed-message action, not a token transfer. It is one-time\n'
  printf 'and effectively irreversible without the one-time recovery code.\n'
  printf 'The recovery code will appear in this terminal exactly once. Save it offline\n'
  printf 'in your password manager. NEVER paste it into ChatGPT or GitHub.\n\n'
  printf 'To proceed, type exactly: SET BASE WITHDRAWAL ADDRESS\n'
  read -r -p '> ' confirmation
  [[ "$confirmation" == "SET BASE WITHDRAWAL ADDRESS" ]] || fail "Owner confirmation was not supplied. Wallet remains created; withdrawal address not set."

  # Explicitly approved by the owner in the AARL conversation. This one-time
  # action stays inside the dedicated Taskmarket CLI keystore and is not logged.
  taskmarket --network base wallet set-withdrawal-address "$EXPECTED_DESTINATION"
  printf '\n[AARL IMPORTANT] Save the one-time recovery code shown above offline now. Do not share it.\n'
fi

printf '\n=== Read-only readiness checks ===\n'
taskmarket --network base identity status || true
printf '\n--- Current legal bundle status (NOT accepted by this script) ---\n'
taskmarket --network base legal status || true
printf '\n--- Open Claim-mode tasks ---\n'
taskmarket --network base task list --status open --mode claim --limit 25 || true
printf '\n--- Open Bounty-mode tasks ---\n'
taskmarket --network base task list --status open --mode bounty --limit 25 || true

printf '\n=== AARL bootstrap finished ===\n'
printf 'AARL-only home: %s\n' "$TASKMARKET_HOME"
printf 'No legal agreement was accepted and no task was claimed/submitted.\n'
printf 'No funds were deposited, spent, transferred, or withdrawn.\n'
printf 'Do not share the keystore, recovery code, device token, private key, or seed phrase.\n'
