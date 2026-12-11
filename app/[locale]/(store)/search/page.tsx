import { SearchPage } from '@/components/pages';
import { pageABConvert } from '@/lib/page-client';
import { countryOfSegment } from '@/lib/abconvert';

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<{ q?: string }> };

export default async function Search({ params, searchParams }: Props) {
  const country = countryOfSegment((await params).locale);
  return <SearchPage query={(await searchParams).q ?? ''} abconvert={await pageABConvert(country)} country={country} />;
}
