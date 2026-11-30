# One-time Cloudflare Workers Builds connection

The existing Worker has already been deployed manually. Connect it to the owner-created public GitHub repository so future tested code pushes deploy automatically.

1. Open Cloudflare Dashboard → Workers & Pages.
2. Select the existing Worker `aarl-revenue-scout-v12`.
3. Open Settings → Builds → Connect to GitHub.
4. Select repository `manish91082-coder/aarl-revenue-scout`.
5. Set production branch to `main`.
6. Root directory: `/`.
7. Build command: `npm run build`.
8. Deploy command: `npm run deploy`.
9. Save and inspect the first build output.

Critical invariants:
- Keep Worker name exactly `aarl-revenue-scout-v12`.
- Keep D1 binding `DB` and existing database ID `a3ba28d7-c44b-411a-ae2f-ff2fb1d28b0f`.
- Keep cron `* * * * *`.
- Do not create a second Worker or D1 database.
- The GitHub repository remains Public by owner decision; it must contain source/config/docs only.
- Never add wallet keys, Taskmarket keystore, recovery codes, MetaMask sessions, OAuth tokens, API tokens or other secrets to the repository.
- Do not configure Cloudflare secrets for wallet signing. The Worker is read-only discovery/state infrastructure.
- After connecting, push a harmless documentation commit and verify a successful Workers Builds deployment before calling auto-deploy enabled.
