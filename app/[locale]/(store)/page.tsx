// The home page, rendered per request so it can price for the visitor's
// country. Test prices render the same way as on a cached page.
import { pageABConvert } from '@/lib/page-client';
import { requestCountry } from '@/lib/request';
import { HomePage } from '@/components/pages';

export const dynamic = 'force-dynamic';

export default async function Home() {
  const [country, abconvert] = await Promise.all([requestCountry(), pageABConvert()]);
  return <HomePage abconvert={abconvert} country={country} />;
}
