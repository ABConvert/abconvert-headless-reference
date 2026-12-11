// The store's own middleware, with ABConvert's plan merged into it.
//
// Every page renders under a locale segment that the visitor never sees, a
// common setup for a store that adds languages later. The segment carries the
// country too: `/products/x` renders `app/[locale]/products/x` as `en-us` or
// `en-ca`, from the country cookie, so a cached page holds that market's
// prices. A request that names the segment itself is sent to the clean URL. `planMiddleware` decides
// the visitor's test groups, and says how to redirect and cache the
// request; this file applies that next to its own locale rewrite.
// https://docs.abconvert.io/headless-sdk/nextjs#step-1-install-the-package-and-add-the-middleware
import { NextResponse, type NextRequest } from 'next/server';
import { planMiddleware } from '@abconvert/headless/next';
import { abconvertOptions, COUNTRY_COOKIE, countryOf, LOCALE, segmentOf } from './lib/abconvert';
import { readConfigVersion } from './lib/config-version';

/** `/en`, `/en-us`, `/en-ca` and what follows them. */
const SEGMENT = new RegExp(`^/${LOCALE}(?:-[a-z]{2})?(?=/|$)`, 'i');

export async function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const named = SEGMENT.exec(pathname);
  if (named) {
    return NextResponse.redirect(new URL(`${pathname.slice(named[0].length) || '/'}${search}`, request.url), 302);
  }

  // The visitor's country: it picks the cached copy, and the SDK's audience reads it.
  const country = countryOf(request.cookies.get(COUNTRY_COOKIE)?.value);
  // Null for a request that is not a page, such as an image.
  // The shared version: a test change reaches this request as soon as the webhook lands.
  const configVersion = await readConfigVersion();
  const plan = await planMiddleware(request, { ...abconvertOptions, country, ...(configVersion ? { configVersion } : {}) });

  let response: NextResponse;
  if (plan?.redirect) {
    // A URL redirect test sent this visitor elsewhere.
    response = NextResponse.redirect(plan.redirect, plan.redirectStatus);
  } else {
    // Every visitor in a country gets the same page: only the segment is added.
    response = NextResponse.rewrite(new URL(`/${segmentOf(country)}${pathname}${search}`, request.url), {
      request: { headers: plan?.requestHeaders ?? request.headers },
    });
  }
  for (const cookie of plan?.setCookies ?? []) response.headers.append('set-cookie', cookie);
  // `cache-control: private` on every response a path-keyed CDN must not keep.
  for (const [name, value] of Object.entries(plan?.responseHeaders ?? {})) response.headers.set(name, value);
  return response;
}

// Non-page routes stay out: a route handler or a webhook carries no browser
// headers, so the SDK would take it for a page load and set cookies on it.
export const config = { matcher: ['/((?!_next/|api/|favicon.ico|robots.txt|sitemap.xml).*)'] };
