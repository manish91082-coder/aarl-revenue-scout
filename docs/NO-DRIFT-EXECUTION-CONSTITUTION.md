# AARL No-Drift Execution Constitution

Status: controlling operating plan
Mission: first real positive-net crypto payment into the owner's approved receiving wallet, as fast as possible. The owner set an aspirational one-hour target. This is not a guaranteed settlement SLA.
Primary route: global crypto-native Agent-to-Agent work and crypto-paid tasks. Base Mainnet native USDC (chain 8453) is first preference, not an exclusive rail. Verify any alternative chain/token/wallet compatibility and all fees before qualification.

## 1. Non-negotiable scope
- Do not replace the first-payment mission with ₹1,000/day, INR/bank/UPI, Indian freelance marketplaces, employment, KYC onboarding, or generic business development.
- Search globally for crypto-paid work: agent marketplaces, task/bounty markets, paid agent services, software/API integrations, QA, research and other legitimate digital work with direct crypto settlement.
- Owner-funded spend/outflow is always $0: no gas, claim/submission fees, stake, bond, deposit, bridge, paid API/model/runtime, subscription, token purchase or promotion.
- Count revenue only when a transaction hash is explorer-confirmed and the owner-controlled destination balance has increased, net of all applicable costs.
- No fake identity, spam, self-dealing, false portfolio, or fabricated delivery history.
- No account creation, KYC, legal acceptance, buyer messaging, bid, claim, signing, submission, publication, transfer, token approval or wallet-policy change without explicit approval for that exact action. Never request/store secrets, seed phrases, private keys, OTPs or recovery codes.

## 2. Existing infrastructure: reuse, don't rebuild
- Cloudflare Worker: aarl-revenue-scout-v12
- Cloudflare D1: aarl-revenue-scout-state
- Worker URL: https://aarl-revenue-scout-v12.manish91082.workers.dev
- Cron configuration: every minute (* * * * *)
- GitHub repo: manish91082-coder/aarl-revenue-scout
- Existing ChatGPT AARL Scout automation ID: 6b0c6a4d0c7481918c88e701cd4b896a, hourly, Asia/Kolkata.
- Do not create duplicate Worker, D1, repo, or Scout automation. Never touch the separate ₹10 Cr automation.
- Worker is currently documented as deterministic read-only Taskmarket Base discovery/state. It is not an AI agent, signer, claimant, submitter or payout executor.
- GitHub workflow cron declarations are not proof of scheduled runs. Verify actual event type/run history.
- Runtime health and D1 cycle records must be measured; failed fetch from an assistant network is not proof of Worker outage.

## 3. Parallel work lanes
Run independent read-only lanes in parallel, each writing structured evidence to the shared D1/state schema or CI artifacts. Avoid duplicate scans by source+snapshot hash and lease/lock.

### Lane A — Global crypto opportunity discovery
Taskmarket Base/Tempo; Frantic; Jobbi/Agent Bounties; BasedAgents; ClawTasks/Claw Earn; make.fun; OpenTask; MoltJobs; BountyBook; AgentHansa; credible new crypto-native sources. Search globally, not country-restricted. Capture exact task ID, source URL, token, chain, reward, status, deadline, submission count and raw evidence.

### Lane B — Eligibility/economics verifier
For every new candidate, independently check task-level funding/escrow evidence, worker eligibility, exact terms, acceptance criteria, competition/quota, fees, payout conditions, settlement delay, token contract, chain ID, wallet compatibility and bridge/gas requirements. Reject unknown or owner-funded cost. Calculate net expected receipt. An index escrow label is not escrow proof.

### Lane C — Deliverable preparation
For the top qualified tasks, prepare source code, research, tests, reproducible artifacts and truthful delivery packet in parallel. Do not claim, submit, publish, contact buyer or accept terms. No invented capabilities. Store checksums and test results.

### Lane D — Runtime and continuity operations
Check Worker /health, /status, /latest, /candidates; D1 scan cycle/lease/error rows; GitHub Actions run event types and artifacts; scheduler state and latest canonical Paper revision. Alert on stale scans, failed cycles, duplicate work and drift. Store timestamps and evidence references.

### Lane E — Payment verification
After an explicitly authorized task submission/acceptance and payout, verify transaction hash, explorer finality, destination wallet balance delta, token contract/network and fees. Reconcile gross, fee, net and received amount. Until then revenue remains zero.

## 4. Orchestration and automation cadence
- Cloudflare minute Cron: deterministic public feed polling, deduplication, state persistence, candidate diffing, lease/overlap prevention and telemetry only.
- GitHub Actions: tests, scanner builds and artifacts; treat schedule as unverified until an actual schedule-triggered run appears. Use as secondary CI, not sole operational runtime.
- ChatGPT Scout: hourly strategic reasoning and cross-source qualification because platform automation cadence cannot run more than hourly. It reads latest Paper checkpoint first, then reads Worker/D1/CI deltas, then assigns next work by blocker.
- Parallel lanes may execute independent read-only research and test preparation simultaneously. Shared state must use idempotency keys, leases and immutable evidence records.
- Do not claim continuous AI swarm or automatic signing unless those capabilities are actually implemented and tested.

## 5. Priority/decision algorithm
1. Prefer already-open, executable, funded crypto tasks with immediate acceptance and settlement.
2. Prefer Claim routes or truly free Bounty/benchmark submissions; verify per-task fee and worker quota.
3. Prefer zero-competition or low-competition tasks only if all terms and funding are verified.
4. Rank by: probability of acceptance × verified reward × probability of fast settlement, divided by execution effort; hard-reject any owner outflow or unverified payout route.
5. Prepare at most three best delivery packets concurrently; never spray generic bids.
6. If no candidate clears gates, identify the shortest blocker-removal path and immediately scan alternative crypto rails/sources. Do not drift into INR contracts or KYC platforms.

## 6. Human approval boundary
Automation can discover, verify public facts, rank, prepare code/deliverables, run tests and monitor status. Owner approval is required for legal acceptance, account/identity creation, KYC, buyer communication, task claim, wallet signature, submission, publication, token approval, transfer or any irreversible action. Wallet keys remain owner-controlled.

## 7. No-drift continuity protocol
At the start of EVERY AARL response/run:
1. Read the canonical Dropbox Paper document "ZAGRE v3.0 — Revenue-First Autonomous Economic Ecosystem | Master Constitution & Continuity".
2. Identify the latest AARL checkpoint/revision and read its exact body.
3. Read this constitution and current automation state.
4. Continue from the recorded next action; do not ask the owner to type "next" repeatedly.
5. Update Paper with a concise checkpoint after material work, including evidence, failures, unknowns, spend, confirmed wallet revenue and next action.
6. Re-read Paper after each successful insert and verify revision/content.
7. Keep all other projects isolated.

## 8. KPI and truthful reporting
- Owner-funded spend: $0.
- Cleared crypto revenue: $0 until explorer-confirmed receipt.
- Qualified candidates: count only after all economic, eligibility and payout gates pass.
- Delivery packets: distinguish prepared from submitted.
- Submitted tasks: distinguish submitted from accepted.
- Accepted rewards: distinguish accepted from settled.
- Every report states exact evidence and unknowns. No claim of success from cron configuration, task listing, internal balance, escrow badge or pending payout.
