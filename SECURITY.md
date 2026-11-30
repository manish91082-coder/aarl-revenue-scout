# Security Policy

## Sensitive information

Never commit:
- private keys, seed phrases or wallet exports;
- MetaMask Server Wallet session files or CLI credentials;
- API tokens, OAuth tokens, device authorization codes, passwords or OTPs;
- personal identity documents, KYC records or private legal acceptance receipts.

## Wallet safety

The existing MetaMask Server Wallet must retain Guard Mode, empty address allowlist/blocklist and rolling 24-hour outflow limit 0. The Worker must never be given signing capability.

## Revenue actions

The Worker is read-only discovery/state infrastructure. It must never claim, sign, submit, accept terms, publish or execute transactions.

## Spend policy

Use Cloudflare Free and D1 Free only. No paid fallback, billing activation, paid AI, paid model/API or paid runtime. Fail closed when quotas are reached.

## Reporting

A reward listing is not revenue. Count revenue only after an explorer-confirmed settled crypto transfer reaches the owner-controlled wallet.
