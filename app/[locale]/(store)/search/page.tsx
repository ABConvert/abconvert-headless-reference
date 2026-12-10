import { SearchPage } from '@/components/pages';
import { pageABConvert } from '@/lib/page-client';

export default async function Search({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  return <SearchPage query={(await searchParams).q ?? ''} abconvert={await pageABConvert()} country="US" />;
}
