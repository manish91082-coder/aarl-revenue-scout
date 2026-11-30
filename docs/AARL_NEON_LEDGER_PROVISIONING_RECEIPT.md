# AARL Neon Ledger Provisioning Receipt

Date: 2026-11-30

## Provisioning result

A new, isolated Neon Free project was created for AARL. No existing Neon project was reused or modified.

- Project name: `aarl-revenue-ledger`
- Project ID: `rough-flower-42405730`
- Organization: `Manu` (Free plan)
- Region: `aws-ap-southeast-1`
- PostgreSQL: 17
- Default branch: `main`
- Branch ID: `br-quiet-term-bi52zcu5`
- Database: `aarl_ledger`
- Compute autoscaling: fixed 0.25 CU min/max
- Scale-to-zero: account default (5-minute inactivity)
- Initial reported compute and storage usage: 0 at project verification

## Migration applied and verified

The following tables exist in the new database:

1. `public.aarl_tasks`
2. `public.aarl_execution_attempts`
3. `public.aarl_payment_evidence`

Verified indexes include:
- Unique `idempotency_key` on execution attempts.
- Unique `(chain_id, transaction_hash)` on payment evidence.
- Unique evidence hash and primary keys.
- Task/time lookup indexes.

## Free-plan guardrails

Neon Free currently advertises 100 projects, 10 branches per project, 100 CU-hours per project/month, 1 GB Postgres storage per project, and 5 GB public network transfer per project/month. Compute suspends at quota exhaustion rather than automatically converting the Free project to paid usage. This is a constrained pilot resource, not an always-on SLA.

## Current integration boundary

- Netlify diagnostic app is deployed and its health endpoint returned `ok: true`.
- Netlify Functions do not yet have `DATABASE_URL` configured.
- The Neon connection string is a privileged secret and has NOT been copied to GitHub, source code, logs, this document, or chat.
- No Netlify connector is available in the connected app tools.
- Browser tab inspection is read-only.
- TinyFish browser automation cannot run: its current wallet balance is -$0.056 USD and its browser/agent runs are metered. No top-up or paid run was initiated.
- Therefore the Neon database is provisioned and migrated, but the Netlify function-to-database integration is pending secure secret injection.

## Safety

No wallet keys, seed phrases, keystores, signatures, or payout secrets are stored in this database. No signing, claim, submission, transfer, withdrawal, approval, swap, or bridging operation is enabled. Revenue status remains NOT YET PAID.
