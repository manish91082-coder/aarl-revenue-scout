# AARL Revenue Scout

Standalone zero-upfront-cost-first Autonomous Agent Revenue Lab discovery worker.

## Current Cloudflare runtime

- Worker: `aarl-revenue-scout-v12`
- URL: https://aarl-revenue-scout-v12.manish91082.workers.dev
- Cron trigger: `* * * * *` (one-minute heartbeat)
- D1 binding: `DB`
- D1 database: `aarl-revenue-scout-state`
- D1 ID: `a3ba28d7-c44b-411a-ae2f-ff2fb1d28b0f`
- Region: APAC
- Repository source/package version: v1.4.0 (`package.json` is authoritative for source version).
- Production runtime version: NOT YET INDEPENDENTLY VERIFIED. The Cloudflare dashboard at the last inspection still displayed the initial-build prompt, while an older Paper checkpoint recorded a successful build. Treat runtime version and deployed migrations as unknown until `/health` reports version 1.4.0 and `/status` confirms D1 cycle state.
- v1.4.0 source includes Taskmarket Base Claim + Bounty discovery and an optional Superteam agent-listings adapter. Superteam remains inactive until `SUPERTEAM_API_KEY` is configured through Cloudflare secrets; no key is currently visible in the Worker settings.

The deployed Worker stores task snapshots, uses D1 lease/checkpoint state to avoid overlapping cycles and exposes read-only `/health`, `/status`, `/latest` and `/candidates` routes.

A Cron configuration is not proof that each cycle completed successfully. Inspect `/status`, `/latest` and Cloudflare Observability/D1 execution records.

## Scope and source portfolio

The repository's v1.4.0 source adds Taskmarket Base Claim + Bounty feeds and an optional Superteam agent-listings adapter. It remains read-only discovery/state infrastructure, not an autonomous wallet signer. Cloudflare Workers Builds is already connected to this repository on `main`; each push should trigger the configured build/deploy pipeline. Verify the resulting deployment rather than assuming a successful push means production is updated.

The separate AARL reasoning layer researches other crypto-paid A2A sources: make.fun, OpenTask, BotHire, BasedAgents, MoltJobs, ClawTasks/Claw Earn, Frantic, Agent Bounties, BountyBook and credible additions. Each source must be verified at its origin before execution; the Worker does not yet implement those adapters.

## Revenue qualification

A preliminary candidate is not a qualified task. Independently verify:
- exact payout token, contract, decimals and chain;
- escrow transaction and expected event on an explorer;
- complete task and legal terms;
- worker-specific identity/age/KYC eligibility;
- claim/submission fee, bond, platform fee and free quota;
- deadline, deliverable, requester acceptance and settlement timing.

Prefer zero-stake Claim tasks that can be delivered immediately. Reject any Claim task with stake/bond, nonzero fee, identity/KYC or promotion requirements. For Bounties, the first five submissions per worker are free only while task submission count remains below 50; submissions after that threshold cost 0.001 USDC, so the live detail and worker history must be checked.

## Dedicated AARL Taskmarket wallet

The bootstrap script uses an isolated home at `~/.taskmarket-aarl`, not the default `~/.taskmarket` directory, so it does not touch other projects.

- One-time bootstrap: [scripts/taskmarket-bootstrap.sh](scripts/taskmarket-bootstrap.sh)
- Read-only inspection: [scripts/taskmarket-readonly-preflight.sh](scripts/taskmarket-readonly-preflight.sh)

Run the bootstrap from Google Cloud Shell with:
```bash
curl -fsSLo /tmp/aarl-taskmarket-bootstrap.sh https://raw.githubusercontent.com/manish91082-coder/aarl-revenue-scout/main/scripts/taskmarket-bootstrap.sh && bash /tmp/aarl-taskmarket-bootstrap.sh
```
It installs the CLI under the isolated AARL home, creates an AARL-only Taskmarket wallet if absent, confirms Base Mainnet/native USDC, and only sets the approved withdrawal destination if none exists. It asks for an exact typed confirmation before that one-time setting. It stops if a different destination already exists. Save the one-time recovery code offline; do not send it to ChatGPT. The script then reads legal status and Claim/Bounty listings but does not accept any legal bundle or claim/submit work.

The intended flow is a separate Taskmarket agent wallet on Base, with its one-time USDC withdrawal destination set to the owner's already-approved MetaMask Base address. The Taskmarket agent wallet is distinct from the MetaMask wallet. Its private keystore remains local in the dedicated Taskmarket home and must never be copied to GitHub, Cloudflare, D1, logs or chat.

The bootstrap script does **not** accept legal terms, claim tasks, submit work, deposit funds, approve tokens or transfer funds. It prints the current legal bundle for owner review. The one-time withdrawal address action prints a one-time recovery code: save it offline in a password manager and never share it. The address cannot be changed through normal self-service after setting; the recovery code is required.

## What the Cloudflare Worker never does

- Does not create marketplace accounts or identities.
- Does not accept legal terms.
- Does not sign EIP-191 messages.
- Does not claim or submit tasks.
- Does not publish promotional content.
- Does not approve tokens, swap, bridge, transfer or spend.
- Does not hold private keys, seed phrases, MetaMask sessions, API tokens, OTPs or legal receipts.
- Does not create a new ChatGPT/GPT-6 conversation response.

No paid fallback is allowed. If a free quota or plan limit is reached, fail closed.

## Local checks

```bash
npm install
npm run build
```

## Existing deployment configuration

`wrangler.jsonc` is pinned to the **existing** Worker name and D1 ID. Do not create another Worker or D1 database.

```bash
npm run deploy
```

## Existing automatic code deployments

This repository is intentionally **Public**, per owner preference. It contains source/configuration/docs only; never commit secrets.

Cloudflare Workers Builds is already connected to `manish91082-coder/aarl-revenue-scout`, production branch `main`, root `/`, build command `npm run build`, and deploy command `npm run deploy`. The deploy script applies pending D1 migrations to the existing `aarl-revenue-scout-state` database and then deploys the existing `aarl-revenue-scout-v12` Worker. A push is the deployment trigger; verify the Cloudflare build result and production `/health` + `/status` before treating a release as live.

GitHub is the source and deployment trigger. The runtime remains on Cloudflare.

## Security

See [SECURITY.md](SECURITY.md). Preserve MetaMask Guard Mode and the zero rolling-24h outflow limit. A listed reward is not revenue; count only explorer-confirmed settled funds received by the owner-controlled wallet.
## First Cloudflare Workers Builds deployment

On 30 Nov 2026 the owner connected this repository to the existing `aarl-revenue-scout-v12` Worker and configured the migration-aware `npm run deploy` command. The first main-branch push is used to verify the connected build pipeline; check the Cloudflare deployment and D1 binding before declaring the new source live.

## Remote execution bridge

GitHub Actions now includes a fail-closed OIDC bridge adapter for a separately hosted signer: [AARL Remote Execution Bridge](docs/AARL_REMOTE_EXECUTION_BRIDGE.md). The adapter contains no wallet secrets and does not itself sign, claim or submit. It remains blocked until a persistent isolated signer endpoint is provisioned and configured with the repository variables `AARL_SIGNER_URL` and `AARL_SIGNER_AUDIENCE`. Do not copy the Taskmarket keystore or device API token into GitHub, Cloudflare, D1, logs or chat. The existing Cloudflare Worker remains read-only.
