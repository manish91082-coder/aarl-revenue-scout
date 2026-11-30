# Taskmarket Base wallet route for AARL

This guide is for the first payout route. It keeps the existing MetaMask Server Wallet separate and never exports or imports its private key.

## Why use a separate Taskmarket agent wallet?

Taskmarket's official `init` creates an EVM wallet plus Solana wallet, registers a device and initiates sponsored/free identity registration. The keystore is encrypted and stored locally under `~/.taskmarket`. It does **not** reuse the existing MetaMask Server Wallet.

The Taskmarket agent wallet can receive earned Base USDC. A per-chain withdrawal address can then be set to the owner's existing Base address, so later Base USDC withdrawals route to that address using gasless EIP-3009 with the platform paying gas.

## Hard owner approvals

1. The owner must review the exact current Terms of Service, Privacy Policy, Risk Disclosure and Acceptable Use Policy bundle returned by `taskmarket legal status`. Only the owner can type the acceptance confirmation and run `taskmarket legal accept` after reading the live version/digest.
2. Before the first `taskmarket wallet set-withdrawal-address`, show the acting Taskmarket wallet, Base Mainnet and exact owner destination address, and obtain explicit owner approval. This is a one-time per-chain setting. Save any recovery code the CLI returns immediately in the owner's password manager; never send it to ChatGPT.
3. Claim, submit or any other marketplace write needs task-specific approval under AARL policy. Never auto-accept terms or silently submit.

## One-time read-only preflight

In Google Cloud Shell:

```bash
curl -fsSLo /tmp/aarl-taskmarket-readonly-preflight.sh https://raw.githubusercontent.com/manish91082-coder/aarl-revenue-scout/main/scripts/taskmarket-readonly-preflight.sh
bash /tmp/aarl-taskmarket-readonly-preflight.sh
```

This installs the official CLI only if absent, lists first-page open Claim and Bounty tasks, and reads local wallet/legal/withdrawal state. It does not create a wallet, accept terms, sign, claim, submit, fund, or transfer.

## Wallet initialization (not automatic)

Only after the owner explicitly approves creating a new, separate Taskmarket worker wallet:

```bash
export TASKMARKET_API_URL=https://api.taskmarket.dev
taskmarket init
```

The CLI shows its current setup/legal flow. Stop at any legal acceptance prompt until the owner has read the exact live bundle and explicitly approves it. Never use a private key import for the existing MetaMask Server Wallet.

Then inspect:

```bash
taskmarket address
taskmarket deposit
taskmarket wallet balance
taskmarket legal status
taskmarket wallet get-withdrawal-address
```

`taskmarket deposit` is a read-only display of the funding address/network/token; do not send a deposit. Confirm Base Mainnet (8453) and Circle USDC before any operation.

## Secret boundaries

Never copy `~/.taskmarket`, keystore files, device API tokens, device encryption keys, recovery codes, private keys, seed phrases or legal receipts into GitHub, Dropbox, D1, Cloudflare Worker variables or chat. Cloud Shell is a short-lived VM, not a 24/7 signer service; its home storage persists, but the VM may be discarded after inactivity.

## Revenue qualification

The Worker is discovery/state only. A candidate must be re-read with `taskmarket task get <taskId>`, including `pendingActions`, before a write. Only zero-stake Claim tasks or Bounty tasks with a valid free submission allowance, zero task-specific fee, no unmet identity/KYC/age requirement, no promotion, feasible deliverable, verified escrow and acceptable settlement terms may proceed. Count revenue only after explorer-confirmed settled USDC reaches the owner-controlled destination.
