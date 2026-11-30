# AARL OIDC validation checkpoint

- Implemented RS256 signature verification against GitHub Actions published JWKS.
- Enforced exact issuer, audience, repository, ref, workflow event, workflow name, and workflow ref.
- Enforced token lifetime and required run identity/JTI claims.
- Added automated positive, negative-scope, expiry, missing-JTI, signature-tampering, and JWKS-outage tests.
- First CI run exposed an over-escaped digit regular expression in run ID validation. The regex was corrected in commit `472ac8eab559d5a9d70d1951e0d4f759af52b85c`.
- A post-fix passing CI result has not yet been observed. Do not treat the verifier as release-approved until the full suite passes.
- Neon replay reservation table/function is provisioned and the live database test returned true on first reservation and false on duplicate.
- OIDC verifier and Neon replay function are not yet wired together in a deployed endpoint.
- No wallet signing or Taskmarket execution is enabled.
