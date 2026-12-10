// ABConvert posts here when a test starts, is edited, is paused or ends
// (ABConvert admin: Integrations, Storefront Webhooks). It sets a new shared
// config version, so the middleware and the pages load the current tests at
// once, revalidates the pages that read it, and purges the CDN.
import { verifyWebhook } from '@abconvert/headless';
import { revalidateTag } from 'next/cache';
import { updateConfigVersion, VERSION_TAG } from '@/lib/config-version';

const EVENTS = new Set(['test.status_changed', 'test.updated', 'webhook.test']);
// The pages that show prices, as visitors request them.
const CDN_PATHS = ['/', '/search', '/products/*', '/collections/*'];

async function purgeCdn(): Promise<void> {
  const endpoint = process.env.CDN_PURGE_URL;
  if (!endpoint) return;
  // Your CDN's purge, for every copy of these paths: each marker and the copy without one.
  const response = await fetch(endpoint, {
    method: 'POST',
    cache: 'no-store',
    headers: { authorization: `Bearer ${process.env.CDN_PURGE_TOKEN ?? ''}`, 'content-type': 'application/json' },
    body: JSON.stringify({ paths: CDN_PATHS }),
  });
  if (!response.ok) throw new Error(`CDN purge failed (HTTP ${response.status})`);
}

export async function POST(request: Request) {
  const secret = process.env.ABCONVERT_WEBHOOK_SECRET;
  if (!secret) return new Response('Webhook secret is missing', { status: 500 });
  let event: unknown;
  try {
    event = await verifyWebhook(request, secret);
  } catch {
    return new Response('Invalid webhook', { status: 400 });
  }
  const type = typeof event === 'object' && event !== null && 'type' in event ? event.type : undefined;
  // A type this store does not know is acknowledged and ignored.
  if (typeof type !== 'string' || !EVENTS.has(type)) return new Response(null, { status: 200 });

  console.log('[abconvert] webhook', new Date().toISOString(), type);
  // Version first: a page rendered after the purge must already load the new tests.
  await updateConfigVersion();
  // Every page that shows prices read the version under this tag.
  revalidateTag(VERSION_TAG);
  await purgeCdn();
  return new Response(null, { status: 200 });
}
