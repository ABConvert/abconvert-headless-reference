// One layout for every page. The client reads no request, so the pages under
// it stay static: one cached copy per page, for every visitor.
import { ABConvertProvider } from '@abconvert/headless/react';
import { pageABConvert } from '@/lib/page-client';
import { SiteChrome } from '@/components/SiteChrome';

export default async function StoreLayout({ children }: { children: React.ReactNode }) {
  const abconvert = await pageABConvert();
  return (
    <ABConvertProvider pageState={abconvert.getPageState()}>
      <SiteChrome>{children}</SiteChrome>
    </ABConvertProvider>
  );
}
