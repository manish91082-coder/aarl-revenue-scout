# AARL Remote Execution Bridge

Status: GitHub control-plane adapter implemented; remote signer runtime NOT provisioned.

## Decision

GitHub Actions is the orchestration/control plane. It must not store or receive the Taskmarket keystore, device API token, private key, seed phrase, or decrypted signing material. The repository is public and SECURITY.md explicitly prohibits copying the AARL keystore to GitHub.

The bridge therefore uses GitHub Actions OIDC to authenticate to a separately hosted signer. No long-lived GitHub PAT or shared bearer secret is required.

## Topology

1. ChatGPT/AARL researches and qualifies a specific task and prepares a deliverable.
2. GitHub Actions receives a manual dispatch with a Taskmarket task ID and a narrowly scoped operation.
3. The workflow obtains a short-lived GitHub OIDC identity token.
4. The remote signer verifies the token and the exact repository, branch, workflow, event, audience and run identity.
5. The signer runs the first-party Taskmarket CLI in a persistent, isolated AARL-only home. The keystore stays on that signer host.
6. The signer independently re-fetches task detail and terms, verifies Base chain 8453, native USDC, escrow, deadlines, identity/eligibility, current worker quota and all applicable costs, then applies the zero-cost policy.
7. The signer returns a sanitized receipt. GitHub records the run and ChatGPT verifies the submission and eventual settlement independently.

## Current hard blocker

No persistent signer host/endpoint is connected to this conversation or configured for this repository. GitHub-hosted runners are ephemeral: a wallet created there would disappear at job end. Persisting the keystore or device token in GitHub Actions secrets/artifacts/cache would violate this project's explicit security policy. The existing Cloudflare Worker is intentionally read-only and must remain non-signing.

Therefore the GitHub workflow is fail-closed until a signer endpoint is provisioned. This is not a Google Cloud Console requirement; it is a requirement for *some* persistent secure signer runtime. No existing runtime is currently verified as suitable.

## GitHub configuration when a signer host exists

Set these repository Actions variables (not secrets):
- `AARL_SIGNER_URL`: HTTPS origin/base URL of the signer.
- `AARL_SIGNER_AUDIENCE`: exact OIDC audience expected by the signer.

The signer must verify GitHub OIDC JWT signatures against GitHub's published JWKS and enforce:
- issuer: `https://token.actions.githubusercontent.com`
- repository: `manish91082-coder/aarl-revenue-scout`
- ref: `refs/heads/main`
- event: `workflow_dispatch`
- workflow: `.github/workflows/remote-execution-bridge.yml`
- audience: exact configured audience
- short token lifetime and unique run ID / replay protection.

The signer endpoint contract is `POST /v1/execute` with JSON:
```json
{
  "operation": "inspect | claim | submit",
  "taskId": "exact Taskmarket task ID",
  "source": {
    "repository": "manish91082-coder/aarl-revenue-scout",
    "ref": "refs/heads/main",
    "sha": "workflow commit SHA",
    "runId": "GitHub Actions run ID",
    "runAttempt": "GitHub Actions attempt"
  }
}
```

It must return only a sanitized receipt, never keystore data, device tokens, signatures, private keys or arbitrary environment values.

## Execution policy

- `inspect`: read-only.
- `claim`: only after current task terms prove zero enforced stake, zero fee, no deposit/bond, no KYC/age/account gate, no promotion requirement, and positive expected net USDC.
- `submit`: only when the worker-specific free quota and all submission costs are independently proven zero; deliverable checks pass; legal terms have been reviewed/accepted by the owner through the official flow where required.
- Never pass `--yes` to bypass stake, legal or cost confirmation.
- Never claim a task with unknown/unreadable terms.
- Never spend, deposit, approve, bridge, swap, transfer, withdraw, change payout destination or set legal acceptance through this bridge.
- A reward listing or submission is not revenue. Only a confirmed Base USDC settlement transaction plus owner-wallet balance proof is PAID AND SETTLED.

## What is implemented now

- GitHub Actions manual-dispatch adapter.
- Short-lived OIDC token acquisition; no static signer credential.
- Input validation and response redaction.
- Fail-closed behavior if signer configuration is absent.
- No wallet secrets or signer implementation in this public repository.

## What remains

A persistent signer endpoint must be provisioned and its existing AARL-only Taskmarket wallet must be verified. The owner must not paste any private key, seed phrase, keystore or device token into ChatGPT or commit it to GitHub.
