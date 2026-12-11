// The home page, rendered per request so it can price for the visitor's
// country. Test prices render the same way as on a cached page.
import { pageABConvert } from '@/lib/page-client';
import { requestCountry } from '@/lib/request';
import { HomePage } from '@/components/pages';

export const dynamic = 'force-dynamic';

export default async function Home() {
  const country = await requestCountry();
  const abconvert = await pageABConvert(country);
  return <HomePage abconvert={abconvert} country={country} />;
}
