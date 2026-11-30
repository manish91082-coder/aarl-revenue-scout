#!/usr/bin/env bash
set -Eeuo pipefail
umask 077

# Read-only AARL preflight, isolated from every other Taskmarket project.
export TASKMARKET_HOME="${TASKMARKET_HOME:-$HOME/.taskmarket-aarl}"
export TASKMARKET_NETWORK="base"
export TASKMARKET_API_URL="https://api.taskmarket.dev"
RUNTIME_DIR="$TASKMARKET_HOME/runtime"
TM_BIN="$RUNTIME_DIR/node_modules/.bin/taskmarket"

mkdir -p "$TASKMARKET_HOME" "$RUNTIME_DIR"
chmod 700 "$TASKMARKET_HOME" "$RUNTIME_DIR"

echo "AARL Taskmarket preflight (READ ONLY)"
echo "Dedicated home: $TASKMARKET_HOME"
echo "Network: Base Mainnet (8453)"
echo "This script does not access ~/.taskmarket or any other project."
echo "No wallet creation, legal acceptance, signing, claim, submission, deposit, withdrawal or transfer."

command -v npm >/dev/null 2>&1 || { echo "npm unavailable"; exit 1; }
if [[ ! -x "$TM_BIN" ]]; then
  echo "[setup] Installing Taskmarket CLI locally inside the AARL-only directory..."
  npm install --prefix "$RUNTIME_DIR" --no-audit --no-fund @lucid-agents/taskmarket@latest
fi
[[ -x "$TM_BIN" ]] || { echo "Taskmarket CLI unavailable"; exit 1; }

echo
echo "=== Base network confirmation (read-only) ==="
"$TM_BIN" --network base deposit

echo
echo "=== Open Claim-mode candidates ==="
"$TM_BIN" --network base task list --status open --mode claim --limit 25

echo
echo "=== Open Bounty-mode candidates ==="
"$TM_BIN" --network base task list --status open --mode bounty --limit 25

echo
echo "=== AARL-only local wallet address ==="
"$TM_BIN" --network base address || echo "No AARL-specific wallet is configured yet."

echo
echo "=== AARL-only legal status (read-only; does not accept) ==="
"$TM_BIN" --network base legal status || true

echo
echo "=== AARL-only Base withdrawal destination (read-only) ==="
"$TM_BIN" --network base wallet get-withdrawal-address || true

echo
echo "PREFLIGHT COMPLETE. No transaction or legal acceptance was requested."
echo "Never share ~/.taskmarket-aarl, device tokens, recovery codes, private keys or seed phrases."
