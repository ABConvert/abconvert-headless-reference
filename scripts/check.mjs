// Checks the caching and routing rules the integration depends on, with plain
// HTTP requests (no browser). Run it against the store or against the CDN:
//
//   BASE=http://localhost:8080 TESTED=/products/<handle in a price test> UNTESTED=/products/<handle in none> npm run check
//
// TESTED is a product page a running price test includes. UNTESTED is a
// product page no price test includes.
//
// MARKER=1 checks a store that runs with the SDK's `cdnMarker` option
// (ABCONVERT_CDN_MARKER=1 here) behind a CDN whose cache key includes the
// abconvert-marker cookie: a tested page is then cacheable for a visitor who
// holds the current marker, and for nobody else.
//
// TESTED and UNTESTED are optional; the checks that need them are skipped
// without them. The checks follow https://docs.abconvert.io/headless-sdk/nextjs.
const BASE = (process.env.BASE || 'http://localhost:3000').replace(/\/$/, '');
const TESTED = process.env.TESTED || '';
const UNTESTED = process.env.UNTESTED || '';
const MARKER = process.env.MARKER === '1';
/** With MARKER=1: the longest a CDN may keep a tested page (s-maxage plus stale-while-revalidate), in seconds. */
const MAX_CDN_LIFETIME = Number(process.env.MAX_CDN_LIFETIME || 300);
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
  for (const segment of ['en', 'en-ca']) {
    const locale = await load(`/${segment}/products/anything`);
    result(locale.status === 302 && locale.location?.endsWith('/products/anything'), `A visit to /${segment}/... redirects to the clean URL (the segment is internal)`, `${locale.status} ${locale.location ?? ''}`);
  }
}

// One copy per country: a Canada visitor never gets the copy priced for the US.
if (UNTESTED || TESTED) {
  const path = UNTESTED || TESTED;
  await load(path, 'country=US');
  const us = await load(path, 'country=US');
  const ca = await load(path, 'country=CA');
  result(us.html !== ca.html, 'The US and Canada get their own copy of a page', us.html === ca.html ? (us.cdn === 'HIT' && ca.cdn === 'HIT' ? 'one stored copy for both: add the country cookie to the CDN cache key' : 'same HTML: do the two markets price this product the same?') : `${us.cdn ?? 'origin'}, ${ca.cdn ?? 'origin'}`);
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
  if (MARKER) {
    const marker = first.setCookies.find((header) => header.startsWith('abconvert-marker='))?.split(';')[0].split('=')[1];
    result(/^m[a-z0-9]+$/.test(marker ?? ''), 'A new visitor gets the marker cookie', marker ?? 'none: is cdnMarker on, and does every running price test place every visitor?');
    result(!/private/.test(second.cacheControl) && /s-maxage/.test(second.cacheControl), 'With the marker, the tested page is cacheable', second.cacheControl || 'no cache-control');
    // A copy stored before a test started, ended or changed is served until it expires: keep that short.
    const lifetime = ['s-maxage', 'stale-while-revalidate'].reduce((sum, name) => sum + Number(new RegExp(`${name}=(\\d+)`).exec(second.cacheControl)?.[1] ?? 0), 0);
    result(lifetime > 0 && lifetime <= MAX_CDN_LIFETIME, `The CDN keeps the tested page for at most ${MAX_CDN_LIFETIME} seconds`, `${lifetime} s: a test change reaches every visitor within about ${lifetime + 60} s`);
    const old = await load(TESTED, jar(['abconvert-marker=mold0'], jar(first.setCookies)));
    result(/private/.test(old.cacheControl) && old.setCookies.some((header) => header.startsWith(`abconvert-marker=${marker};`)), 'A visitor with an old marker stays private and gets the current one', `${old.cacheControl}; ${sdkCookies(old.setCookies).join(', ')}`);
    // `x` is the never-shared marker the SDK gives a visitor on a preview link or in a forced test group.
    // This sends it directly; it does not open a preview or force URL (the SDK's tests cover that step).
    const preview = await load(TESTED, jar(['abconvert-marker=x'], jar(first.setCookies)));
    result(/private/.test(preview.cacheControl) && preview.cdn !== 'HIT', 'A request with the never-shared marker (preview or forced test group) is never answered from a cache', `${preview.cacheControl} ${preview.cdn ?? ''}`);
    if (viaCdn) {
      const third = await load(TESTED, jar(first.setCookies));
      result(third.cdn === 'HIT', 'The CDN answers a visitor with the marker from its cache', String(third.cdn));
      // The marker is the same in every country: the key needs the country cookie too.
      const holder = jar(first.setCookies);
      await load(TESTED, `${holder}; country=US`);
      const usHit = await load(TESTED, `${holder}; country=US`);
      const caFirst = await load(TESTED, `${holder}; country=CA`);
      const shared = caFirst.html === usHit.html;
      result(usHit.cdn === 'HIT' && !shared, 'With the marker, a visitor in Canada never gets the copy the CDN stored for the US', shared ? (caFirst.cdn === 'HIT' ? 'the US copy, from the cache: the key leaves out the country cookie. Key on country and abconvert-marker' : 'same HTML: do the two markets price this product the same?') : `US ${usHit.cdn}, Canada ${caFirst.cdn}`);
      // The rule this option depends on: the cache key includes the marker cookie.
      const stranger = await load(TESTED);
      result(stranger.cdn !== 'HIT' && sdkCookies(stranger.setCookies).includes('abconvert-visitor'), 'The CDN sends a visitor without the marker to the server', stranger.cdn === 'HIT' ? 'HIT: the cache key leaves out the abconvert-marker cookie. Add it, or turn cdnMarker off: new visitors are getting a cached page before they have a test group' : String(stranger.cdn));
    }
  } else {
    result(/private/.test(second.cacheControl), 'It stays private for a returning visitor', second.cacheControl || 'no cache-control');
    if (viaCdn) result(first.cdn !== 'HIT' && other.cdn !== 'HIT' && second.cdn !== 'HIT', 'The CDN never answers a tested page from its cache', `${first.cdn}, ${other.cdn}, ${second.cdn}`);
  }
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
    // While a price test runs, every product page is private, this one included; with the marker, cacheable for its holders.
    if (MARKER) result(!/private/.test(second.cacheControl), 'With the marker, it is cacheable while a price test runs', second.cacheControl || 'no cache-control');
    else result(/private/.test(second.cacheControl), 'It is private while a price test runs', second.cacheControl || 'no cache-control');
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
