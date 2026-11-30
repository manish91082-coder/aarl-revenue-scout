#!/usr/bin/env bash
set -Eeuo pipefail

# Isolate AARL from every other Taskmarket project/wallet on this machine.
export TASKMARKET_HOME="${TASKMARKET_HOME:-$HOME/.taskmarket-aarl}"
export TASKMARKET_NETWORK="base"
export TASKMARKET_API_URL="https://api.taskmarket.dev"

echo "AARL Taskmarket preflight (READ ONLY)"
echo "Dedicated home: $TASKMARKET_HOME"
echo "Network: Base Mainnet (8453)"
echo "No other project's ~/.taskmarket data will be read or modified."
echo "No wallet creation, legal acceptance, signing, claim, submission, deposit, withdrawal or transfer."

if ! command -v taskmarket >/dev/null 2>&1; then
  echo "[setup] Installing official Taskmarket CLI..."
  npm install -g @lucid-agents/taskmarket@latest
fi

echo
echo "=== Base network confirmation (read-only) ==="
taskmarket --network base deposit

echo
echo "=== Open zero-stake Claim-mode candidates ==="
taskmarket --network base task list --status open --mode claim --limit 25

echo
echo "=== Open Bounty-mode candidates ==="
taskmarket --network base task list --status open --mode bounty --limit 25

echo
echo "=== AARL-only local wallet address ==="
taskmarket --network base address || echo "No AARL-specific wallet is configured yet."

echo
echo "=== AARL-only legal status (read-only; does not accept) ==="
taskmarket --network base legal status || true

echo
echo "=== AARL-only Base withdrawal destination (read-only) ==="
taskmarket --network base wallet get-withdrawal-address || true

echo
echo "PREFLIGHT COMPLETE. No transaction or legal acceptance was requested."
echo "Never share ~/.taskmarket-aarl, device tokens, recovery codes, private keys or seed phrases."
