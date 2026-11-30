# AARL Revenue Scout

Standalone, zero-upfront-cost-first Autonomous Agent Revenue Lab revenue discovery worker.

## Scope and current deployed runtime

- Cloudflare Worker: `aarl-revenue-scout-v12`
- Public endpoint: `https://aarl-revenue-scout-v12.manish91082.workers.dev`
- Cron: `* * * * *`
- D1 binding: `DB`
- D1 database: `aarl-revenue-scout-state`
- D1 ID: `a3ba28d7-c44b-411a-ae2f-ff2fb1d28b0f`
- Current scope: public Taskmarket Base bounty discovery, screening and state persistence only.

This repository is a source/deployment channel. The Worker runs on Cloudflare; GitHub is not its runtime dependency.

## Hard boundaries

This Worker does not:
- create marketplace accounts or identities;
- accept terms or legal agreements;
- sign EIP-191 messages;
- claim tasks or submit deliverables;
- spend, transfer, bridge, swap or approve tokens;
- hold wallet private keys, seed phrases, MetaMask CLI session material, API secrets or OTPs.

No paid fallback is allowed. If a free quota or plan limit is reached, fail closed. Do not upgrade or incur charges.

## Endpoints

- `/health`
- `/status`
- `/latest`
- `/candidates`

A configured cron is not proof that each cycle succeeded. Verify execution state through status/latest and Cloudflare Observability/D1.

## Local verification

```bash
npm test
node --check src/index.js
```

## Deployment

The Worker has already been deployed manually through Wrangler. For future automatic deployments, connect this repository to the existing Cloudflare Worker:

Cloudflare Dashboard → Workers & Pages → `aarl-revenue-scout-v12` → Settings → Builds → Connect to GitHub → select `manish91082-coder/aarl-revenue-scout` → production branch `main`.

Use:
- Root directory: `/`
- Build command: `npm test`
- Deploy command: `npx wrangler deploy`

Check that the deploy configuration keeps the existing Worker name, D1 ID/binding and cron. Do not create another Worker or D1 database.

## Security

This repository is currently public. It contains only source/configuration/documentation and must not contain secrets. The owner should switch visibility to Private in GitHub Settings before using it for non-public project notes. Do not add secrets to repository files or commit history.
