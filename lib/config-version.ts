// The version of your ABConvert tests that every server shares. The webhook
// route (app/api/abconvert/webhook) sets a new one when a test starts, ends or
// is edited; the middleware and the pages hand it to the SDK, which then loads
// the current tests at once instead of waiting for its copy to expire.
//
// It lives in a Redis that every instance reads (a Redis REST endpoint such as
// Upstash: JSON command arrays, reads from the primary). The middleware runs on
// the edge runtime, so it is read over HTTP. `npm run version-store` is a local
// stand-in. Without ABCONVERT_VERSION_URL the SDK falls back to its 60-second copy.
// https://docs.abconvert.io/headless-sdk/nextjs
const url = process.env.ABCONVERT_VERSION_URL;
const key = process.env.ABCONVERT_VERSION_KEY || 'abconvert-config-version';

/** The cache tag of every page that read the version. */
export const VERSION_TAG = `abconvert-config:${key}`;

// A page cached for everyone keeps the version it read under VERSION_TAG until
// the webhook revalidates the tag (or 60 seconds pass); everything else reads it live.
type Reader = 'request' | 'page';
const caching = (reader: Reader): RequestInit =>
  reader === 'page' ? { next: { tags: [VERSION_TAG], revalidate: 60 } } : { cache: 'no-store' };

async function redis<T>(command: string[], reader: Reader = 'request'): Promise<T> {
  const response = await fetch(url!, {
    method: 'POST',
    ...caching(reader),
    headers: { authorization: `Bearer ${process.env.ABCONVERT_VERSION_TOKEN ?? ''}`, 'content-type': 'application/json' },
    body: JSON.stringify(command),
  });
  const body = (await response.json()) as { result: T; error?: string };
  if (!response.ok || body.error) throw new Error('Could not reach the ABConvert config version');
  return body.result;
}

/** Undefined when no shared version is set up. A failed read is undefined too: the SDK's own copy is used. */
export async function readConfigVersion(reader: Reader = 'request'): Promise<string | undefined> {
  if (!url) return undefined;
  try {
    return (await redis<string | null>(['GET', key], reader)) ?? 'initial';
  } catch (error) {
    // Next.js signals (a page turning dynamic) are not failures: let them through.
    if (typeof error === 'object' && error !== null && 'digest' in error) throw error;
    console.error('[abconvert]', (error as Error).message);
    return undefined;
  }
}

export async function updateConfigVersion(): Promise<void> {
  if (!url) return;
  await redis<string>(['SET', key, crypto.randomUUID()]);
}
