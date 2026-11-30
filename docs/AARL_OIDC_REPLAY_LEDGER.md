# AARL OIDC Replay Ledger

This migration adds an atomic one-time token reservation primitive.

- Stores only SHA-256 of the JWT `jti`, not the raw JWT or raw JTI.
- Unique primary key prevents the same token ID from being reserved twice.
- `aarl_reserve_oidc_jti` returns true only for the first reservation.
- Rejects malformed hashes, nonnumeric run identities, expired tokens, and tokens expiring more than 15 minutes in the future.
- The caller must run this only after cryptographic JWT verification.
- This is a replay primitive, not complete execution authorization.
- Cleanup of expired rows is a separate bounded maintenance task; no auto-delete job is enabled.
