# GitHub Actions OIDC verifier

This module cryptographically validates GitHub Actions OIDC JWTs before a signer may consider a request.

## Exact accepted identity
- Issuer: `https://token.actions.githubusercontent.com`
- Repository: `manish91082-coder/aarl-revenue-scout`
- Ref: `refs/heads/main`
- Event: `workflow_dispatch`
- Workflow: `AARL remote execution bridge`
- Workflow ref: `manish91082-coder/aarl-revenue-scout/.github/workflows/remote-execution-bridge.yml@refs/heads/main`
- Audience: caller-supplied configured audience, required and exact
- Algorithm: RS256 only; signing key selected by `kid` from GitHub's published JWKS

## Checks
Signature, issuer, audience, subject, repository, ref, event, workflow, workflow ref, run ID, run attempt, JTI, expiry, issued-at, optional not-before, and maximum 15-minute token lifetime.

## Explicit remaining work
- This verifier is not yet wired to a deployed signer endpoint.
- JTI hash is returned for a future atomic database replay ledger; the module itself does not persist or reject previously used JTI values.
- Database credentials are not configured in Netlify.
- No wallet, Taskmarket, claim, submit, or payment action is enabled.
