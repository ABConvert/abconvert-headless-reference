// One layout for every page. The client reads no request, so the pages under
// it stay static: one cached copy per page, for every visitor.
import { ABConvertProvider } from '@abconvert/headless/react';
import { pageABConvert } from '@/lib/page-client';
import { countryOfSegment } from '@/lib/abconvert';
import { SiteChrome } from '@/components/SiteChrome';

type Props = { children: React.ReactNode; params: Promise<{ locale: string }> };

export default async function StoreLayout({ children, params }: Props) {
  const abconvert = await pageABConvert(countryOfSegment((await params).locale));
  return (
    <ABConvertProvider pageState={abconvert.getPageState()}>
      <SiteChrome>{children}</SiteChrome>
    </ABConvertProvider>
  );
}
