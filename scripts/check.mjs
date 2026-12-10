// Checks the caching and routing rules the integration depends on, with plain
// HTTP requests (no browser). Run it against the store or against the CDN:
//
//   BASE=http://localhost:8080 TESTED=/products/<handle in a price test> UNTESTED=/products/<handle in none> npm run check
//
// TESTED is a product page a running price test includes. UNTESTED is a
// product page no price test includes.
//
// TESTED and UNTESTED are optional; the checks that need them are skipped
// without them. The checks follow https://docs.abconvert.io/headless-sdk/nextjs.
const BASE = (process.env.BASE || 'http://localhost:3000').replace(/\/$/, '');
const TESTED = process.env.TESTED || '';
const UNTESTED = process.env.UNTESTED || '';
const viaCdn = await fetch(`${BASE}/__cdn/stats`).then((r) => r.ok).catch(() => false);

let failed = 0;
let passed = 0;
let skipped = 0;
const result = (ok, name, detail = '') => {
  if (!ok) failed++;
  else passed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};
const skip = (name, why) => { skipped++; console.log(`SKIP  ${name}  (${why})`); };

const GOOGLEBOT = 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)';

/** A test group's price, as <TestPrice> renders it. The style and script in the <head> name the attribute too, so match the element. */
const PRICE_BLOCK = /<span[^>]*\sdata-abt="/;
/** Every Set-Cookie name seen, to check that none is the removed abconvert-key cookie. */
const cookiesSeen = new Set();

/** One page request as a browser makes it: a document load, with the given cookies. */
async function load(path, cookie = '', userAgent = 'Mozilla/5.0 (reference-store check)') {
  const response = await fetch(`${BASE}${path}`, {
    redirect: 'manual',
    headers: { 'sec-fetch-dest': 'document', accept: 'text/html', 'user-agent': userAgent, ...(cookie ? { cookie } : {}) },
  });
  const setCookies = response.headers.getSetCookie?.() ?? [];
  const html = await response.text();
  for (const header of setCookies) cookiesSeen.add(header.split('=')[0]);
  return { status: response.status, location: response.headers.get('location'), cacheControl: response.headers.get('cache-control') ?? '', setCookies, cdn: response.headers.get('x-cdn-cache-status'), html };
}
const jar = (setCookies, previous = '') => {
  const all = new Map(previous.split('; ').filter(Boolean).map((pair) => [pair.split('=')[0], pair]));
  for (const header of setCookies) all.set(header.split('=')[0], header.split(';')[0]);
  return [...all.values()].join('; ');
};
const sdkCookies = (setCookies) => setCookies.map((header) => header.split('=')[0]).filter((name) => name.startsWith('abconvert-'));

console.log(`Checking ${BASE}${viaCdn ? ' through the CDN stand-in' : ''}\n`);

// Routing that holds whatever the tests.
{
  const locale = await load('/en/products/anything');
  result(locale.status === 302 && locale.location?.endsWith('/products/anything'), 'A visit to /en/... redirects to the clean URL (the locale is internal)', `${locale.status} ${locale.location ?? ''}`);
}

if (TESTED) {
  const first = await load(TESTED);
  const names = sdkCookies(first.setCookies);
  result(names.includes('abconvert-visitor'), 'A new visitor on a tested page gets the SDK cookies', names.join(', ') || 'none: is a test running, or is the page in no test?');
  result(/private/.test(first.cacheControl), 'A new visitor\'s tested page is private', first.cacheControl || 'no cache-control');
  result(PRICE_BLOCK.test(first.html), 'The tested page holds a price block for each test group (data-abt)', PRICE_BLOCK.test(first.html) ? '' : 'none: does the page render <TestPrice>, and has it revalidated since the test started?');
  // One cached copy for everyone: a second new visitor, placed on their own, gets the same HTML.
  const other = await load(TESTED);
  result(other.html === first.html, 'Two new visitors get byte-identical HTML', other.html === first.html ? `${first.html.length} bytes` : `${first.html.length} and ${other.html.length} bytes: something on the page renders per visitor, or the page revalidated between the two requests`);
  const second = await load(TESTED, jar(first.setCookies));
  result(!sdkCookies(second.setCookies).length, 'A returning visitor gets no Set-Cookie', sdkCookies(second.setCookies).join(', '));
  result(/private/.test(second.cacheControl), 'It stays private for a returning visitor', second.cacheControl || 'no cache-control');
  if (viaCdn) result(first.cdn !== 'HIT' && other.cdn !== 'HIT' && second.cdn !== 'HIT', 'The CDN never answers a tested page from its cache', `${first.cdn}, ${other.cdn}, ${second.cdn}`);
  // A known crawler is in no test: it gets the page with no cookies.
  const crawler = await load(TESTED, '', GOOGLEBOT);
  result(crawler.status === 200 && !crawler.setCookies.length, 'A known crawler gets the tested page with no cookies', `${crawler.status} ${crawler.setCookies.map((header) => header.split('=')[0]).join(', ')}`);
  result(/private/.test(crawler.cacheControl), 'It stays private for the crawler', crawler.cacheControl || 'no cache-control');
} else {
  skip('Tested page checks', 'set TESTED to a product page a running price test includes');
}

if (UNTESTED) {
  const first = await load(UNTESTED);
  const second = await load(UNTESTED, jar(first.setCookies));
  result(!PRICE_BLOCK.test(second.html), 'A product page in no price test holds no price blocks', PRICE_BLOCK.test(second.html) ? 'found data-abt: a price test includes a product on this page' : '');
  result(!second.setCookies.length, 'It carries no Set-Cookie for a returning visitor', second.setCookies.map((header) => header.split('=')[0]).join(', '));
  if (TESTED) {
    // While a price test runs, every product page is private, this one included.
    result(/private/.test(second.cacheControl), 'It is private while a price test runs', second.cacheControl || 'no cache-control');
  } else {
    result(!/private/.test(second.cacheControl) && /s-maxage/.test(second.cacheControl), 'With no price test running, it is cacheable', second.cacheControl || 'no cache-control: without TESTED, this check expects a store with no price test');
    if (viaCdn) {
      const third = await load(UNTESTED, jar(first.setCookies));
      result(third.cdn === 'HIT', 'The CDN answers it from its cache', String(third.cdn));
    }
  }
} else {
  skip('Untested page checks', 'set UNTESTED to a product page no price test includes');
}

result(!cookiesSeen.has('abconvert-key'), 'No response sets an abconvert-key cookie', [...cookiesSeen].join(', ') || 'no cookies set');

console.log(`\n${passed} passed, ${failed} failed, ${skipped} check groups skipped.`);
console.log(skipped ? 'Coverage incomplete: supply the missing inputs above.' : 'Routing/cache checks complete. Checkout and attribution still need the browser walkthrough.');
process.exit(failed ? 1 : 0);
