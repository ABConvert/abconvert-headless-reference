// The SDK options, in one place: the middleware, the layouts, the pages and
// the cart actions all read them.
// https://docs.abconvert.io/headless-sdk/nextjs#step-1-install-the-package-and-add-the-middleware
import type { NextOptions } from '@abconvert/headless/next';

export const abconvertOptions: NextOptions = {
  shop: process.env.ABCONVERT_SHOP || '',
  storefrontKey: process.env.ABCONVERT_STOREFRONT_KEY || '',
  // Only for a staging or development ABConvert backend; unset in production.
  ...(process.env.ABCONVERT_BASE_URL ? { baseUrl: process.env.ABCONVERT_BASE_URL } : {}),
  // Only behind a CDN whose cache key includes the abconvert-marker cookie (README, "Keep tested pages in the CDN").
  ...(process.env.ABCONVERT_CDN_MARKER === '1' ? { cdnMarker: true } : {}),
  // A failed or slow load shows the original store for that request. Log it.
  onError: (error) => console.error('[abconvert]', error.message),
};

/** The header's country selector writes this cookie. It is the Storefront API `@inContext` country and the SDK's `country`. */
export const COUNTRY_COOKIE = 'country';
export const COUNTRIES = ['US', 'CA'] as const;
export type Country = (typeof COUNTRIES)[number];

export function countryOf(value: string | undefined | null): Country {
  return (COUNTRIES as readonly string[]).includes(value ?? '') ? (value as Country) : 'US';
}

/**
 * The segment the middleware rewrites every page into: `en-us`, `en-ca`. A
 * cached page reads its country from it, so Next.js keeps one copy of a page
 * per country, priced for that market, and never one per test group.
 */
export const LOCALE = 'en';
export const segmentOf = (country: Country): string => `${LOCALE}-${country.toLowerCase()}`;
export const countryOfSegment = (segment: string): Country => countryOf(segment.slice(LOCALE.length + 1).toUpperCase());
