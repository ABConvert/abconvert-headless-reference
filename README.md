# ABConvert headless reference store

A Next.js storefront that runs ABConvert tests with `@abconvert/headless`, set up the way a Next.js 14 App Router store behind Google Cloud CDN is: page caching, a locale rewrite in its own middleware, Storefront API carts through server actions, and checkout on Shopify.

Use it to see a working integration, to copy from, and to check your own store against. Read [INTEGRATION-NOTES.md](./INTEGRATION-NOTES.md) before you integrate: one short rule per thing that matters, from caching to checkout.

| Your stack | In this store |
|---|---|
| Next.js 14.2 App Router, React 18 | `next@14.2.35`, `react@18.3.1` |
| Pages cached with ISR | Product and collection pages `revalidate = 60`; home, cart and search render per request |
| A locale segment the visitor never sees | `middleware.ts` rewrites `/products/x` to `app/[locale]/products/x`, with the visitor's country in the segment (`en-us`, `en-ca`), and redirects a visit to the segment itself to the clean URL |
| `Cache-Control: public, s-maxage=60` on product and collection pages | A `headers()` rule in `next.config.mjs` |
| Google Cloud CDN, cache key on the path and the `country` cookie | `scripts/cdn.mjs`, a local stand-in that behaves the same way |
| Storefront API through the Headless channel | `lib/shopify.ts`, with the private token on the server |
| Add to Cart, Buy Now, Buy with Shop Pay | Server actions and a cart permalink |
| A cart drawer with recommendations | `components/CartDrawer.tsx`, priced on the server |
| Prices by country | A country selector; `@inContext(country:)` and the cart's `buyerIdentity.countryCode` |

## Quick start

You need Node.js 20 or later.

```bash
npm ci
npm run dev
```

Open http://localhost:3000. With nothing configured, the store reads `hardware.mock.shop`, Shopify's public sample catalog: pages and carts work, but no test runs, because ABConvert is not installed on that store. Open the **ABConvert** panel at the bottom right to see what the SDK knows on each page.

## Run it end to end on a dev store

Follow the ordered [customer E2E walkthrough](./E2E-TESTING.md) for prerequisites, price and URL-redirect checks, test payment, and attribution troubleshooting. A rendered page or successful HTTP check alone does not establish end-to-end success.

This is the real check: a test price on your storefront, the same price in Shopify checkout, and the order counted in the test.

### 1. Connect the store through the Headless channel

1. In the Shopify admin, install the [Headless channel](https://apps.shopify.com/headless) and click **Create storefront**. Shopify's guide: [Getting started with the Storefront API](https://shopify.dev/docs/storefronts/headless/building-with-the-storefront-api/getting-started).
2. Open the storefront (**Sales channels**, **Headless**, your storefront). In **Storefront API tokens**, copy the private access token, and the public one as a fallback.
3. In **Storefront API permissions**, keep read access to product listings and write access to checkouts, which the cart needs. Shopify lists `unauthenticated_read_product_listings` and `unauthenticated_write_checkouts` for [international pricing](https://shopify.dev/docs/storefronts/headless/building-with-the-storefront-api/markets/international-pricing).

Every Storefront API call in this store runs on the server, so it sends the private token in `Shopify-Storefront-Private-Token` and the shopper's IP in `Shopify-Storefront-Buyer-IP` on the requests a shopper causes, as [Shopify asks](https://shopify.dev/docs/api/storefront#authentication). Without the buyer IP, Shopify may throttle those requests or treat them as a bot. Never send the private token to the browser.

### 2. Connect ABConvert

1. Install ABConvert on the same store, and ask your ABConvert contact to turn on the headless SDK for it.
2. In ABConvert, open **Integrations**, **Headless Storefront**, click **Create key**, and copy the key. You can revoke a key at any time.
3. On the same page, save `http://localhost:8080` as the **Storefront URL** while you test locally, and change it to your live storefront's address once you deploy. Preview links from ABConvert then open on this store instead of your online store.

### 3. Configure and run

```bash
cp .env.example .env.local
```

Fill in:

```bash
SHOPIFY_STORE_DOMAIN=your-store.myshopify.com
SHOPIFY_STOREFRONT_PRIVATE_TOKEN=your-private-access-token
ABCONVERT_SHOP=your-store.myshopify.com
ABCONVERT_STOREFRONT_KEY=your-storefront-key
SITE_URL=http://localhost:8080
NEXT_PUBLIC_ABCONVERT_DEBUG=1
```

The debug setting must be present **before the build** to show the ABConvert panel. `SITE_URL` is the origin you browse through the CDN.

Then build and start. Caching only happens in a production build: `npm run dev` renders every request.

```bash
npm run build && npm run start
```

In a second terminal, put the CDN stand-in in front and browse http://localhost:8080 instead:

```bash
npm run cdn
```

### 4. Create a test and check it

1. In ABConvert, create a price test on one of your products and leave it in **Preview**.
2. In the test's **Preview Test** card, open **Variant A**'s link. With `http://localhost:8080` saved as your storefront URL, it opens on this store with Variant A forced for the rest of your visit. Go to the product page: it shows Variant A's price, and the panel shows the forced test group.
3. Open a collection with that product, the cart drawer and the cart page. All show the same price.
4. Go to checkout four ways: **Checkout** in the cart drawer, **Checkout** on the cart page, **Buy Now**, and **Buy with Shop Pay**. Each checkout line shows Variant A's price.
5. Open **Control**'s link. Every page and checkout show Control's price.
6. Launch the test. Wait about two minutes (see [After you launch, edit or end a test](#after-you-launch-edit-or-end-a-test)), open a private window without the preview link, and browse as a new visitor. The browser sends the assignment, the exposure, page views and add to cart to ABConvert; a completed order shows in the test's results.

The full walk-through is in [Preview and check your integration](https://docs.abconvert.io/headless-sdk/preview).

## How it works

```
Browser ─▶ Google Cloud CDN ─▶ Next.js middleware ─▶ page route ─▶ Next.js cache
           (key: path and      planMiddleware()       /en-us/products/x  one copy per page
            country cookie)    decides test groups                       and country, with
                               sets cookies once                         every test group's
                                                                         price
                               marks priced pages
                               private
```

1. **The middleware decides.** `planMiddleware` reads or creates the visitor, places them in each test, writes the SDK's cookies only when they change, and redirects for a URL redirect test. It does not rewrite the request: the only rewrite is the store's own locale segment.
2. **Next.js caches one copy of each page per country, for everyone in that country.** The middleware puts the country from the `country` cookie in the segment, and the page reads it from there, so the copy holds that market's prices without reading a cookie. The pages get their client from `createPageABConvert` (`lib/page-client.ts`), which reads nothing about the visitor. For a product variant in a price test, `<TestPrice>` renders every test group's price, then the original price. A product variant in no test renders the plain price.
3. **A script shows the visitor their price.** `<TestPriceScript />` in the root layout's `<head>` reads the visitor's test groups from the `abconvert-state` cookie and shows their price before the page paints, and again after a client-side navigation. A visitor in no test, or with JavaScript off, sees the original price.
4. **The CDN never stores a priced page while a price test runs.** The middleware sets `cache-control: private` on every product, collection, search and home page, for every visitor. The CDN passes those pages to Next.js, which answers from its cache. With no price test, product and collection pages keep `public, s-maxage=60` and the CDN serves them, except a response that sets cookies, such as a first visit, and a page served before the SDK loaded your tests: both are `private`.
5. **The browser tracks.** The provider in the layout sends assignments and events, and the exposure for each test whose price is on the page. The store's `<Exposure>` component remains only on the cart page and in the cart drawer, where prices do not go through `<TestPrice>`.
6. **The cart carries the test groups to checkout.** The cart actions write ABConvert's cart and line attributes. ABConvert's Shopify Functions read them in checkout and charge the test price; the web pixel and the order carry the same visitor.

Every test group's price is in the page's HTML, so anyone who reads the page source can see all of them.

## Where ABConvert plugs in

| File | What it does | Docs |
|---|---|---|
| `lib/abconvert.ts` | The SDK options, shared by everything below | [Next.js, step 2](https://docs.abconvert.io/headless-sdk/nextjs#step-1-install-the-package-and-add-the-middleware) |
| `middleware.ts` | `planMiddleware`, merged with the store's own locale rewrite | [Next.js, step 2](https://docs.abconvert.io/headless-sdk/nextjs#step-1-install-the-package-and-add-the-middleware) |
| `lib/page-client.ts` | `createPageABConvert`: the client for the cached pages, with no visitor | [Next.js](https://docs.abconvert.io/headless-sdk/nextjs) |
| `app/layout.tsx` | `<TestPriceScript />` in the `<head>` | [Prices](https://docs.abconvert.io/headless-sdk/prices) |
| `app/[locale]/(store)/layout.tsx` | `ABConvertProvider` with the page's state | [Next.js](https://docs.abconvert.io/headless-sdk/nextjs) |
| `app/api/abconvert/preview/route.ts` | `previewRoute()`: turns on Next.js Draft Mode for a preview link | [Preview](https://docs.abconvert.io/headless-sdk/preview) |
| `components/ProductView.tsx` | Canonical URLs built from the route params | [Next.js, step 4](https://docs.abconvert.io/headless-sdk/nextjs#common-mistakes) |
| `components/Price.tsx` | `<TestPrice>`: every test group's price on a cached page. It passes the product type and prices, for a test by product type | [Prices](https://docs.abconvert.io/headless-sdk/prices) |
| `lib/price.ts` | The visitor's test price for the cart page and the drawer, read per request | [Prices](https://docs.abconvert.io/headless-sdk/prices) |
| `lib/cart.ts`, `app/actions.ts` | Cart and line attributes on every cart change, checked again before checkout | [Cart](https://docs.abconvert.io/headless-sdk/cart) |
| `lib/drawer.ts`, `components/CartDrawer.tsx` | The cart drawer, priced on the server | [Cart](https://docs.abconvert.io/headless-sdk/cart) |
| `components/Tracking.tsx`, `ProductViewed.tsx`, `AddToCart.tsx` | Page views, product views and add to cart | [Tracking](https://docs.abconvert.io/headless-sdk/tracking) |
| `components/ShopPayLink.tsx` | A cart permalink with the visitor's test groups | [Cart](https://docs.abconvert.io/headless-sdk/cart) |
| `components/DebugPanel.tsx` | The panel: visitor, test groups, forcing | [Preview](https://docs.abconvert.io/headless-sdk/preview) |

## Caching rules to keep

- **Add the `country` cookie to the CDN cache key.** The store renders one copy of a page per country. A key on the path alone serves the first country's copy, and its prices, to every country. On Google Cloud CDN, `--cache-key-include-named-cookie=country`. `npm run cdn` keys on it the same way.
- **Keep `private` on every response that has it.** The middleware's `Cache-Control` wins over a `headers()` rule in `next.config.mjs`, as in this store. A proxy or load balancer that rewrites `Cache-Control` in front of Next.js must leave `private` alone. If it sets `public` on every product page, the CDN can store a page rendered for a preview link and serve it to everyone. Try it: `ORIGIN_REWRITE=force npm run cdn`.
- **Cloud CDN does not cache a response whose `Vary` names headers outside its allowed list**, such as the `RSC` that Next.js adds. A storefront whose product pages answer `Vary: Accept-Encoding` already rewrites it. Keep doing so for pages without `private`.
- **Client-side navigations bypass the CDN.** Next.js fetches them with an `RSC` header, and Next.js answers them from its own cache.
- **A preview renders per request.** A preview link passes once through `app/api/abconvert/preview/route.ts`, which turns on Next.js Draft Mode for that browser. Cached pages then render per request with the test in Preview, until the visitor's session ends. Everyone else keeps the cached copy.

## Keep tested pages in the CDN

By default, while a price test runs every product page is `private`, so each visit reaches Next.js. With the SDK's `cdnMarker` option, the CDN can answer visitors the server has already placed in their test groups. Everyone else still reaches Next.js first.

How it works:

- When the middleware has placed a visitor in every running price test, it sets an `abconvert-marker` cookie. Its value is the same for every such visitor and changes when a test starts, ends or is edited.
- A request that carries the current marker gets the page without `private`, so your own `s-maxage` applies. A request with no marker or an old one stays `private`, and the response sets the current marker.
- The page is the same for both test groups. The script in the `<head>` shows each visitor their own price from their cookie.

Turn it on only after the CDN rule is in place. Without the rule, a new visitor gets a cached page before the server has met them and sees the original price.

1. Add the cookie to the CDN cache key. On Google Cloud CDN:

   ```bash
   gcloud compute backend-services update YOUR_BACKEND_SERVICE --global \
     --cache-key-include-named-cookie=country,abconvert-marker
   ```

   The flag replaces the backend service's list of named cookies, so list any you already key on alongside it. The CDN must also not store a response that sets a cookie. Cloud CDN does not.

2. Set `ABCONVERT_CDN_MARKER=1` (it turns on `cdnMarker` in `lib/abconvert.ts`) and deploy.

3. Check it. Locally, `npm run cdn:marker` runs the stand-in with the country and the marker in its cache key:

   ```bash
   BASE=http://localhost:8080 MARKER=1 TESTED=/products/your-tested-product UNTESTED=/products/another-product npm run check
   ```

   Run plain `npm run cdn` instead to see the check fail the way a CDN without the rule does.

Two rules for the CDN:

- **It must honour the origin's cache headers.** Do not use `cdnMarker` with a mode that caches every response whatever its headers say, such as Cloud CDN's `FORCE_CACHE_ALL`. It would store a `private` page that sets one visitor's cookies and serve it to everyone. Use `USE_ORIGIN_HEADERS`.
- **Keep the CDN lifetime of pages that show prices short: five minutes at most.** This store uses 60 seconds. After a test starts, ends or is edited, a visitor can be answered from a copy made before the change for up to 60 seconds plus that lifetime (`s-maxage` plus `stale-while-revalidate`). This holds for a visitor with the marker as well as a new one: the CDN keeps answering the old marker until its copies expire. In that window the page shows the price from before the change, while the cart, the drawer and checkout show the current one. The first request of theirs that reaches Next.js (a client-side navigation, a prefetch, a cart action) moves them to the new marker. `npm run check` with `MARKER=1` fails above 300 seconds (`MAX_CDN_LIFETIME`). If you cache for longer, purge those paths when you start, end or edit a test.

What to expect:

- **A preview link or a forced test group is never answered from the cache.** The visitor's marker moves to a value the server always answers `private`, until their session ends.
- **After a test starts, ends or is edited**, visitors move to a new marker once the old copies expire or on their first request that reaches Next.js, whichever comes first. Their next page then reaches Next.js.
- **If the rule is missing**, the SDK reports it in the browser: pass `onError` to `<ABConvertProvider>` to receive it, or look for `[ABConvert] cdnMarker is on` in the console.
- A visitor a running price test cannot place yet, such as one whose audience needs a country you do not send, gets no marker and keeps reaching Next.js.

## Country targeting

A test whose audience targets a country needs the visitor's country on every request. Shopify Oxygen, Cloudflare and Vercel add it. On Google Cloud, have the load balancer add it as a custom request header:

```bash
gcloud compute backend-services update YOUR_BACKEND_SERVICE --global \
  --custom-request-header='x-country:{client_region}'
```

The flag replaces the backend service's custom request headers, so list any you already set alongside it. Without the header, the SDK makes no decision for such a test, and every visitor sees your original store. Try it locally with `CDN_COUNTRY=US npm run cdn`.

## After you launch, edit or end a test

Without a webhook, a cached page shows the old price until two copies refresh: the SDK's copy of your tests on each server (up to 60 seconds), then the page itself (`revalidate = 60` in this store, and the first request after that still gets the old copy while Next.js renders the new one). Allow about two minutes. Checkout always charges by the current test, and the cart and the drawer show Shopify's cart cost, so the shopper sees the right price before paying.

With the webhook, the change reaches every visitor within seconds. It needs `@abconvert/headless` 0.2.0 or later, for `verifyWebhook` and `configVersion`:

1. ABConvert posts to `app/api/abconvert/webhook/route.ts` when a test starts, is edited, is paused or ends.
2. The route checks the signature with `verifyWebhook`, sets a new config version in a Redis every server reads (`lib/config-version.ts`), revalidates the pages that read it, and purges the CDN.
3. The middleware and the pages pass that version to the SDK as `configVersion`. A new version makes the SDK load the current tests before it answers, even inside its 60 seconds.

To set it up:

1. In ABConvert, open **Integrations**, **Storefront Webhooks**, and save `https://<your store>/api/abconvert/webhook`. Copy the signing secret into `ABCONVERT_WEBHOOK_SECRET`.
2. Set `ABCONVERT_VERSION_URL` (and `ABCONVERT_VERSION_TOKEN`) to a Redis REST endpoint every server reaches, such as Upstash. The middleware runs on the edge runtime, so it reads the version over HTTP.
3. Set `CDN_PURGE_URL` to your own purge integration. It must clear every copy of the priced paths: each marker and the copy without one.

Locally, `npm run version-store` is a stand-in for the Redis, and the stand-in CDN purges on `CDN_PURGE_URL=http://127.0.0.1:8080/__cdn/purge`.

A page cached for everyone reads the version with a fetch tagged `abconvert-config:<key>`, so it keeps a static copy until the webhook revalidates that tag. A `cache: 'no-store'` read inside `unstable_cache` does not work for those pages on Next.js 14: the render fails with "Dynamic server usage" and the page keeps the SDK's 60-second copy.

`app/api/revalidate/route.ts` stays for other changes, such as a product edit in Shopify:

```bash
curl -X POST http://localhost:3000/api/revalidate \
  -H "x-revalidate-secret: $REVALIDATE_SECRET" \
  -H "content-type: application/json" -d '{"handle":"your-tested-product"}'
```

## Cart drawer

The drawer opens from the header and after Add to Cart, on any page. Three rules keep it consistent with checkout, and they apply to any drawer, mini cart or slide-out cart you build:

- **Price it on the server.** Most pages are cached, and a cached page holds test prices only for the products on it. A drawer priced in the browser has no test price for any other product, while checkout charges the test price. Here the drawer's contents come from a server action (`lib/drawer.ts`). Lines and the subtotal use Shopify's cart cost: once the cart carries ABConvert's attributes, Shopify applies the test price to it, so it is exactly what checkout charges. Recommendations, which are not in the cart yet, are priced by the ABConvert client built from the request.
- **Check the cart attributes when the shopper checks out.** The drawer's Checkout button calls `startCheckout`, which writes the attributes again if they no longer match the visitor's tests, then sends the shopper to checkout. Without it, a cart made before a test launched shows the test price in the drawer and checks out at the original price.
- **Treat every add as an add to cart.** The drawer's recommendation buttons write the line attributes on the server and call `track('product_added_to_cart')`, as the product page does.

## Checkout

- Shopify recommends putting checkout on a subdomain of your storefront's domain, such as `checkout.example.com` for `example.com`, so the shopper's consent carries into checkout. See [Shopify's consent guide](https://shopify.dev/docs/storefronts/headless/hydrogen/analytics/consent).
- The cart ID carries a secret key. This store keeps it in an httpOnly cookie and never puts it in a page, as [Shopify asks](https://shopify.dev/docs/storefronts/headless/building-with-the-storefront-api/cart/manage).
- Checkout charges the test price only when the cart has ABConvert's attributes. If checkout shows the original price, open **Cart attributes** on the cart page: `groupInfo` must name the test.

## Check your own store

`scripts/check.mjs` checks the routing and caching rules with plain HTTP requests: `private` on a tested page, the same HTML for two new visitors, and a price block for each test group. Point it at a product page a running price test includes, and one no price test includes:

```bash
BASE=http://localhost:8080 TESTED=/products/your-tested-product UNTESTED=/products/another-product npm run check
```

## The SDK package

The store installs [`@abconvert/headless`](https://www.npmjs.com/package/@abconvert/headless) from npm. Its five entries are `@abconvert/headless`, `/react`, `/next`, `/hydrogen` and `/hydrogen/analytics-provider`; this store uses the first three.

## Upgrading from 0.1.x

To hand the upgrade to a coding agent, use [UPGRADE-PROMPT.md](UPGRADE-PROMPT.md).

1. Delete the `app/[locale]/abconvert/[pageKey]/` routes, and the SDK's rewrite from your middleware. Keep your own locale rewrite.
2. Remove the `onlyOwnProductPrices` and `cdnKeyedByCookie` options and the `ABCONVERT_CDN_KEYED_BY_COOKIE` variable.
3. Remove the `abconvert-key` cookie from your CDN's cache key. If your pages are priced by country, key on your country cookie instead, and put the country in the route your middleware rewrites to (see `middleware.ts`).
4. Build the pages' client with `createPageABConvert`, and render prices with `<TestPrice>`.
5. Add `<TestPriceScript />` to the root layout's `<head>`.
6. Add `app/api/abconvert/preview/route.ts` with `export const GET = previewRoute()`.
7. If you revalidate on demand, drop the call for the `[pageKey]` route.

## Next.js versions

The SDK supports the App Router on Next.js 14.2.10 and later 14.2 releases, 15.1 to 15.4, and 16. Earlier 14 releases replace the middleware's `cache-control: private` with their own cache header, so a CDN could serve one test group's page to everyone. Next.js 15.5 renders every page a middleware rewrites on every request, with or without ABConvert, and 15.0 does not cache a page on its first request. On Next.js 16, rename `middleware.ts` to `proxy.ts` and its function to `proxy` (`npx @next/codemod@canary middleware-to-proxy .`).

## Project layout

```
middleware.ts                       locale rewrite + ABConvert plan
next.config.mjs                     Cache-Control rule for product and collection pages
lib/abconvert.ts                    SDK options, country
lib/page-client.ts                  the client for the cached pages
lib/config-version.ts               the shared config version the webhook sets
lib/shopify.ts                      Storefront API: catalog and cart
lib/request.ts                      the shopper's country and IP
lib/cart.ts                         the visitor's cart and its attribute check
lib/drawer.ts                       the cart drawer's contents, priced on the server
lib/price.ts                        the visitor's test price, for the cart and the drawer
app/actions.ts                      Add to Cart, Buy Now, country
app/layout.tsx                      <TestPriceScript /> in the <head>
app/[locale]/(store)/               the pages: one cached copy each, for every visitor
app/api/abconvert/preview/route.ts  the preview route (Draft Mode)
app/api/abconvert/webhook/route.ts  ABConvert's webhook: new config version, revalidate, purge
components/                         price, tracking, cart buttons, cart drawer, debug panel
scripts/cdn.mjs                     Google Cloud CDN stand-in
scripts/check.mjs                   routing and caching checks
scripts/version-store.mjs           stand-in for the shared Redis that holds the config version
app/api/revalidate/route.ts         on-demand revalidation of a product page
```

This store sells one product variant per product and has no customer accounts. To target customers, pass `customer` to the SDK from your customer session: see [Targeting](https://docs.abconvert.io/headless-sdk/targeting#customer).
