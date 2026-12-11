# Integration notes

What to know before you add ABConvert to a Next.js storefront. Each note is a rule the reference store follows, and why. Read them before you integrate, and again before you launch your first test.

## Four caches, four rules

A headless store holds a copy of something in four places. Each has its own rule.

| Layer | What it holds | Rule |
|---|---|---|
| Your CDN | Whole pages, keyed by path | While a price test runs, it stores no product, collection, search or home page. The SDK marks those `private`. |
| Next.js | Whole pages, keyed by route | One copy per page, for everyone, with every test group's price in it. It shows a change to a test once the page revalidates. |
| The SDK, on each server | Your tests | Fresh for 60 seconds, then refreshed behind the next request. A server with no copy waits for at most 1 second, and the first page of a preview link for at most 10 seconds. |
| The browser | The visitor's test groups, in the `abconvert-state` cookie | `<TestPriceScript />` uses it to show the visitor's price. A product that is not on the page has no test price in the browser. |

## A price test touches almost every page

- While a price test runs, every home, collection, search and product page is `private` to a path-keyed CDN, a product page in no test included. Those pages still come from Next.js's cache, so they are not rendered per visit. What you lose is the CDN hit.
- The SDK decides from the URL alone, by Shopify's URL conventions. A page with prices at another path, such as `/deals` or a brand page, gets no `private`: a path-keyed CDN can store it and answer a preview link from the stored page. Render such pages per request, or give them a URL the SDK knows.
- Render every price on a cached page with `<TestPrice>`, and put `<TestPriceScript />` in the root layout's `<head>`. A price rendered another way shows the original price to every visitor, while checkout charges the test price.
- Every test group's price is in the page's HTML. Anyone who reads the page source can see all of them.
- Pass the product's type, price and compare-at price from the Storefront API on every price read, cart lines included (`components/Price.tsx`, `lib/price.ts`). A price test by product type has a rule instead of a price per product variant, so a read without them finds no test price: the page shows the original price while checkout charges the test price. They change nothing for a test of specific products.
- When a test of specific products and a test by product type both cover a product, the test of specific products sets its price, Control included: a visitor in its Control sees the original price, even when they are in a changed test group of the test by product type. The test by product type prices that product only for a visitor the other test leaves out. Checkout charges in the same order, so the page and checkout agree.

## Your CDN

- You need no CDN setting. While a price test runs, priced pages go past the CDN to Next.js's cache.
- Cloud CDN never stores a response with `Set-Cookie`, `private` or `no-store`. It does not store a response whose `Vary` names a header outside its allowed list, and Next.js adds `Vary: RSC`. Rewrite `Vary` to `Accept-Encoding` in front of Next.js.

## Next.js

- A click inside your site is not a page load. Next.js fetches the new page's content with an `RSC` header, and a CDN never caches those, so they always reach the middleware. The SDK plans those fetches too, including the Back button after a server action such as Add to Cart.
- Reading cookies, headers or `useSearchParams()` in a page makes it render per request. Build the page's client with `createPageABConvert`, which reads none, and key your page view tracking on the path only.
- Use Next.js 14.2.10 or a later 14.2 release, 15.1 to 15.4, or 16. Earlier 14 releases replace the middleware's `cache-control: private`, version 15.0 does not cache a page on its first request, and 15.5 renders every page behind a middleware rewrite on every request.
- A middleware `Cache-Control` value wins over a `headers()` rule in `next.config`. A proxy that rewrites `Cache-Control` in front of Next.js must keep `private`.
- Keep non-page routes out of the middleware matcher: route handlers, webhooks, anything under `/api`. A script's request has no browser headers, so the SDK would take it for a page load, assign it a test group and set cookies.
- Never skip prefetches in the matcher. Next.js's middleware guide shows a `missing` rule for the `next-router-prefetch` header; with it, a prefetch bypasses the middleware, and the SDK does not decide the visitor's test groups for it.
- Next.js runs a server action only when the request's `Origin` matches its `Host` or `X-Forwarded-Host`. A proxy or CDN in front of Next.js must pass the host through, or you list your domains in `serverActions.allowedOrigins`. Otherwise every Add to Cart fails, with or without ABConvert.
- Price a cached page for its market through the route, not a cookie: the middleware puts the country in the segment it rewrites to, and the page reads it from `params`. A page that reads the country cookie renders per request.
- On-demand revalidation by path refreshes one country's copy of a page: call `revalidatePath('/en-us/products/<handle>')` for each country's segment. See `app/api/revalidate/route.ts`.

## Cart, drawer and checkout

- Checkout charges what the cart attributes say. Write them on every cart change, and check them again on the cart page and in the drawer before the Checkout button. A cart made before a launch has none for the new test.
- Once the attributes are on the cart, Shopify's own cart already applies the test price: a line's `cost.amountPerQuantity` and the cart's `cost.subtotalAmount` include it, while the product variant's `price` stays the original. Show the line cost in your cart and drawer. It is exactly what checkout charges, also in the minutes after a test changes.
- A cart drawer opens on cached pages, and a cached page holds test prices only for the products on it. Price the drawer on the server: cart lines from Shopify's cart cost, recommendations from the SDK client built from the request.
- Every add to cart, including from a drawer's recommendations, writes the line attributes and tracks `product_added_to_cart`.

## After you launch, edit or end a test

- Cached pages can show the old price for about two minutes: up to 60 seconds for the SDK's copy, then the page's own `revalidate` time (60 seconds in this store). Checkout always charges by the current test.
- Shorten it by calling your revalidate route, `revalidatePath` or `revalidateTag` when a test changes, and `refreshTests()` on each server.
- Ending is the safe direction. Checkout charges the original price as soon as Shopify no longer has the test, whatever an old cart says.

## Tracking

- The SDK sends events only for a visitor in at least one running test, and never for a forced or preview visit. "No events" during a check usually means no test is live, or the window still carries a forced test group.
- Known crawlers, such as Googlebot, get no test group, no cookies and no events. They get the same cached page as everyone, and with no cookie it shows the original price.
- The SDK records the exposure for each test whose price is on the page. Call `trackExposure` yourself only where a price does not go through `<TestPrice>`, such as the cart page and the cart drawer (`components/Exposure.tsx`).
- The SDK sends with `sendBeacon`. Chrome DevTools lists those under "Other", so the "Fetch/XHR" filter hides them.
- Call `track('page_viewed')` on every navigation and `track('product_viewed')` on product pages. Page views feed engagement metrics; product views feed product results and product group results.

## Preview and forcing

- A test in Preview shows only in a preview session. The link passes once through `app/api/abconvert/preview/route.ts`, which turns on Next.js Draft Mode for that browser: cached pages then render per request, until the visitor's session ends. Everyone else keeps the cached copy. Its preview link carries a preview key; append `abconvert_force=<test ID>:<index>` to pick a test group. The key is remembered for the rest of the visit.
- Save your storefront's address under **Integrations**, **Headless Storefront** in ABConvert, and preview links from the admin, the API and MCP open on your storefront. Until you do, they open on your online store; replace the domain and keep the query parameters.
- A test in Preview still makes the pages it could change `private` at your CDN, for every visitor, so the preview link is never answered from a stored page. Do not leave a price test in Preview for days: preview it, then launch it or move it back to Draft.
- Test groups count from 0. Control is 0, Variant A is 1.
- A forced test group lasts for the rest of the visit, until 30 minutes after the last page. Use a private window to check as a new visitor.

## Loading failures

- A request that times out shows the original store, marked `private` so your CDN does not keep it, and logs nothing unless you pass `onError`. Pass it, so a timeout does not look like a missing test.
- Keep the default `cacheTtl` of 60 seconds in production. A shorter value refreshes more often for no gain, because a server with a copy never makes a request wait for a refresh.

## Shopify's Headless channel

- Use the private access token on the server, in `Shopify-Storefront-Private-Token`. Never send it to the browser.
- Send the shopper's IP in `Shopify-Storefront-Buyer-IP` on requests a shopper causes, or Shopify may throttle them.
- Set the cart's country in `buyerIdentity.countryCode`, and query prices with `@inContext(country:)`, so cart and checkout charge that market.
- The cart ID carries a secret key. Keep it in an httpOnly cookie.
- Put checkout on a subdomain of your storefront's domain, so consent carries over.
- A dev store shows its password page before checkout. A headless browser cannot get past it, so finish checkout checks in a real browser.
