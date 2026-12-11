// On-demand revalidation of a product page, for example from Shopify's
// `products/update` webhook through your own backend.
//
//   curl -X POST http://localhost:3000/api/revalidate \
//     -H "x-revalidate-secret: $REVALIDATE_SECRET" \
//     -H "content-type: application/json" -d '{"handle":"the-collection-snowboard-hydrogen"}'
import { revalidatePath } from 'next/cache';
import { NextResponse, type NextRequest } from 'next/server';
import { COUNTRIES, segmentOf } from '@/lib/abconvert';

export async function POST(request: NextRequest) {
  const secret = process.env.REVALIDATE_SECRET;
  if (!secret || request.headers.get('x-revalidate-secret') !== secret) {
    return NextResponse.json({ error: 'Not allowed' }, { status: 401 });
  }
  const { handle } = (await request.json().catch(() => ({}))) as { handle?: string };
  if (!handle || !/^[a-z0-9-]+$/i.test(handle)) return NextResponse.json({ error: 'A product handle is required' }, { status: 400 });

  // The route under each segment the middleware rewrites to: one copy per country.
  for (const country of COUNTRIES) revalidatePath(`/${segmentOf(country)}/products/${handle}`);
  return NextResponse.json({ revalidated: true, handle, at: new Date().toISOString() });
}
