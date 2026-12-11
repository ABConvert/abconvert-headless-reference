// Product and collection pages answer `public, s-maxage=60`, so a CDN such as
// Google Cloud CDN keeps them for a minute. While a price test runs, the
// ABConvert middleware sets `private` on them, and the middleware's value wins
// over this rule: those pages go past the CDN to Next.js, which still serves
// its one cached copy of each page to every visitor.
/** @type {import('next').NextConfig} */
export default {
  reactStrictMode: true,
  poweredByHeader: false,
  async headers() {
    return ['/products/:path*', '/collections/:path*'].map((source) => ({
      source,
      headers: [{ key: 'Cache-Control', value: 'public, s-maxage=60' }],
    }));
  },
};
