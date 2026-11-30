#!/usr/bin/env bash
set -u

export TASKMARKET_API_URL="${TASKMARKET_API_URL:-https://api.taskmarket.dev}"

echo "AARL Taskmarket Base preflight (READ ONLY)"
echo "API: ${TASKMARKET_API_URL}"
echo "No wallet creation, terms acceptance, signing, claim, submission, deposit or transfer will be performed."

if ! command -v taskmarket >/dev/null 2>&1; then
  echo "[setup] Installing official Taskmarket CLI..."
  npm install -g @lucid-agents/taskmarket@latest || exit 1
fi

echo
echo "=== Network confirmation ==="
curl -fsS "${TASKMARKET_API_URL}/trpc/network.info" || echo "network.info unavailable; verify Base Mainnet through taskmarket deposit output later."

echo
echo "=== Open zero-stake Claim-mode candidates (first page) ==="
taskmarket task list --status open --mode claim --limit 20 || echo "Claim list request failed; inspect CLI error."

echo
echo "=== Open Bounty-mode candidates (first page) ==="
taskmarket task list --status open --mode bounty --limit 20 || echo "Bounty list request failed; inspect CLI error."

echo
echo "=== Existing local wallet address (read-only) ==="
taskmarket address || echo "No Taskmarket keystore is configured on this Cloud Shell yet."

echo
echo "=== Current legal bundle status (read-only) ==="
taskmarket legal status || echo "Legal status unavailable until a Taskmarket wallet is configured."

echo
echo "=== Registered Base withdrawal destination (read-only) ==="
taskmarket wallet get-withdrawal-address || echo "No Taskmarket withdrawal destination could be read."

echo
echo "PREFLIGHT COMPLETE. No transaction or side effect was requested."
echo "Never share ~/.taskmarket, API tokens, recovery codes, private keys or seed phrases."
