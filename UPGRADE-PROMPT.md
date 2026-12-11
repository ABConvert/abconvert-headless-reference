# Upgrade prompt for a coding agent

A prompt for a storefront on `@abconvert/headless` 0.1.x. It adds ABConvert's webhook, then moves the store to 0.2.0, as two pull requests. Paste it into your coding agent, in your storefront's repository.

```text
This Next.js storefront uses @abconvert/headless 0.1.x. Do two tasks, as two pull requests.

Reference implementation: https://github.com/ABConvert/abconvert-headless-reference (main). Its PR #10 shows the migration.

PR 1: ABConvert webhook, new code only, no SDK upgrade
- Add app/api/abconvert/webhook/route.ts. Verify the signature with the standardwebhooks package (https://www.npmjs.com/package/standardwebhooks) against the raw body, using ABCONVERT_WEBHOOK_SECRET. Answer 400 when it fails.
- Act on test.status_changed and test.updated: revalidate the pages that show prices, then purge the CDN. Answer 200 to any other type and do nothing.
- Answer within 5 seconds. Run slow work after responding.
- Use this project's existing CDN purge if there is one. If there is none, leave a clearly named function and tell me what it needs.

PR 2: migrate to 0.2.0 (reference README, "Upgrading from 0.1.x")
- First grep for "@abconvert/headless", pageKey, abconvert-key and cdnKeyedByCookie, and tell me your plan: which pages and components show prices, how the country is decided, and whether prices differ by country.
- API source of truth: node_modules/@abconvert/headless/README.md and dist/*.d.ts after install.
- Delete the [pageKey] routes and the SDK rewrite to them. Keep abconvertMiddleware.
- Remove the options pageKey, rewritePrefix, onlyOwnProductPrices, cdnKeyedByCookie.
- On cached pages, use createPageABConvert({ ..., country }).
- Wrap every price in <TestPrice>. Add <TestPriceScript /> to the root layout's <head>.
- Add app/api/abconvert/preview/route.ts: export const GET = previewRoute();
- Add the cdnMarker option behind an env variable (ABCONVERT_CDN_MARKER). I set it when this PR deploys, after the CDN rule is live.
- If prices differ by country, render one cached copy per country, as the reference does.

Rules: do not change CDN settings or deploy. Never commit a secret. Keep cache-control: private wherever the middleware sets it.

List the CDN changes for me to make, without making them:
- Before PR 2 deploys: add the abconvert-marker cookie to the cache key and keep abconvert-key. Add the query parameters abconvert_preview_key, abconvert_experiment_id and abconvert_force to the key too.
- When PR 2 deploys: set ABCONVERT_CDN_MARKER and purge the CDN once.
- After it is stable: remove abconvert-key from the cache key.
- Key on our country cookie too if prices differ by country.

Verify: typecheck, build and tests pass, and a webhook with a wrong signature gets 400. End with what you changed, what you verified, and what is left for me.
```

## What you do yourself

The agent changes code only. These steps are yours, in this order:

1. Add the `abconvert-marker` cookie to your CDN's cache key, and keep `abconvert-key`. Add the query parameters `abconvert_preview_key`, `abconvert_experiment_id` and `abconvert_force` too.
2. Deploy 0.2.0 with `ABCONVERT_CDN_MARKER` set, and purge the CDN once.
3. Once it is stable, remove `abconvert-key` from the cache key.

In ABConvert, open **Integrations**, **Webhooks**, save your route's URL, and copy the signing secret into `ABCONVERT_WEBHOOK_SECRET`.

## References

| What | Where |
|---|---|
| Upgrade steps | [README, "Upgrading from 0.1.x"](README.md#upgrading-from-01x) |
| The same migration on this store | [Pull request 10](https://github.com/ABConvert/abconvert-headless-reference/pull/10) |
| Webhooks | https://docs.abconvert.io/api-reference/webhooks |
| Next.js caching and CDN | https://docs.abconvert.io/headless-sdk/nextjs-caching |
| Signature library | https://www.npmjs.com/package/standardwebhooks |
