# One-time Cloudflare Builds connection

The Worker is already deployed manually. This repository is the source channel for future tested changes.

1. Open Cloudflare Dashboard → Workers & Pages.
2. Select the existing Worker `aarl-revenue-scout-v12`.
3. Open Settings → Builds → Connect to GitHub.
4. Select repository `manish91082-coder/aarl-revenue-scout`.
5. Set production branch to `main`.
6. Root directory: `/`.
7. Build command: `npm run build`.
8. Deploy command: `npm run deploy`.
9. Keep the existing Worker name and D1 binding/database ID in `wrangler.jsonc`.
10. Save and verify the first build's output.

Important:
- Do not create a second Worker or D1 database.
- Do not add API tokens or secrets to this repository.
- This repository is currently public; switch it to Private in GitHub Settings before adding anything sensitive.
- This repository's deploy config must not change the existing task-revenue scope.
