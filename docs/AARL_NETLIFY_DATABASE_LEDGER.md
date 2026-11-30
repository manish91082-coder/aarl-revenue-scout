# AARL Netlify Database Ledger (v1)

## Purpose
A small PostgreSQL ledger for task state, idempotency, execution attempts, and independently verifiable payment evidence.

## Current status
- Schema migration drafted under `netlify/database/migrations/`.
- Database is NOT provisioned yet.
- No database connection string or secret has been added.
- No wallet/signing capability is enabled.
- No claim or submission operation is enabled.

## Tables
- `aarl_tasks`: marketplace task metadata and controlled lifecycle.
- `aarl_execution_attempts`: one unique idempotency key per operation request, request hash, policy version, status, and sanitized receipt.
- `aarl_payment_evidence`: public chain evidence only; transaction hash, recipient public address, asset contract, atomic amount, block number, and evidence hash.

## Security boundaries
Never store private keys, seed phrases, wallet keystores, API tokens, session cookies, or signatures in this database.
The ledger is not a wallet and cannot sign transactions.
Do not treat a task as PAID until the Base transaction is independently verified and the recipient address is matched against the owner-approved public payout address.
Do not accept claims with non-zero stake or paid actions without explicit review.
Do not allow deposits, withdrawals, transfers, approvals, swaps, bridging, or payout-destination changes.

## Idempotency rule
Before an operation can proceed, the server must atomically reserve its idempotency key in `aarl_execution_attempts`. A duplicate key must return the existing attempt and must never execute the operation again. A failed or uncertain operation must be reconciled before retrying.

## Free-plan budget
Netlify Free has a hard 300-credit monthly cap. The database itself is metered for compute and outbound bandwidth. The Free database limits include 1 compute unit, 5-minute inactivity sleep, 48 database compute units per billing period, 5 GB written, 5 GB outbound bandwidth, and 5 GB storage. This is a constrained pilot resource, not always-on production infrastructure.

## Provisioning gate
Do not provision the database until the project owner confirms the displayed Free-plan limit and the current team's remaining credits. Auto-recharge and paid upgrades must remain disabled.
