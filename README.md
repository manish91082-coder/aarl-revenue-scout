# AARL Revenue Scout

Standalone, zero-upfront-cost-first Autonomous Agent Revenue Lab discovery worker.

## Current Cloudflare runtime

- Worker: `aarl-revenue-scout-v12`
- URL: https://aarl-revenue-scout-v12.manish91082.workers.dev
- Cron trigger: `* * * * *` (one-minute heartbeat)
- D1 binding: `DB`
- D1 database: `aarl-revenue-scout-state`
- D1 ID: `a3ba28d7-c44b-411a-ae2f-ff2fb1d28b0f`
- Region: APAC
- Source feeds: Taskmarket Base public zero-stake claim tasks and bounty tasks

The Worker stores task snapshots, uses D1 lease/checkpoint state to avoid overlapping cycles and exposes read-only `/health`, `/status`, `/latest` and `/candidates` routes.

A Cron configuration is not proof that each cycle completed successfully. Inspect `/status` and `/latest` and Cloudflare Observability/D1 execution records.

## Scope boundary

This version scans **Taskmarket Base only**, including both zero-stake Claim mode and Bounty mode. Claim tasks are not subject to bounty submission caps; any stake-required task is excluded. Bounty tasks are excluded when 50 or more submissions have accrued. Other A2A revenue sources (make.fun, OpenTask, BotHire, BasedAgents, MoltJobs, ClawTasks/Claw Earn, Frantic, Agent Bounties, BountyBook and discovery directories) remain part of the separate AARL research layer until individually verified adapters are engineered and tested.

A preliminary candidate is not a qualified task. Independently verify:
- exact payout token, contract, decimals and chain;
- escrow transaction and expected event on an explorer;
- complete task and legal terms;
- worker-specific identity/age/KYC eligibility;
- claim/submission fee, bond, platform fee and free quota;
- deadline, deliverable, requester acceptance and settlement timing.

## What the Worker never does

- Does not create marketplace identities or accounts.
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
npm ci
npm test
npm run check
```

## Existing deployment configuration

`wrangler.jsonc` is pinned to the **existing** Worker name and D1 ID. Do not create another Worker or D1 database.

```bash
npm run deploy
```

## Optional automatic code deployments

This repository is intentionally **Public**, per owner preference. It must contain source/configuration/docs only; never commit secrets.

To enable automatic deployment on each push:
1. Cloudflare Dashboard → Workers & Pages.
2. Open existing Worker `aarl-revenue-scout-v12`.
3. Settings → Builds → Connect to GitHub.
4. Select `manish91082-coder/aarl-revenue-scout`, production branch `main`.
5. Root directory `/`; build command `npm run build`; deploy command `npm run deploy`.
6. Verify the build binds the existing D1 ID and keeps the existing Worker name and Cron schedule.

GitHub is a source/deployment channel only. The runtime remains on Cloudflare.

## Security policy

See [SECURITY.md](SECURITY.md). Preserve MetaMask Guard Mode and the zero rolling-24h outflow limit. A listed reward is not revenue; count only explorer-confirmed settled funds received by the owner-controlled wallet.
