import { notFound } from 'next/navigation';
import { CollectionPage } from '@/components/pages';
import { pageABConvert } from '@/lib/page-client';
import { countryOfSegment } from '@/lib/abconvert';

export const revalidate = 60;
export const generateStaticParams = () => [];

type Params = { params: Promise<{ locale: string; handle: string }> };

export async function generateMetadata({ params }: Params) {
  return { alternates: { canonical: `/collections/${(await params).handle}` } };
}

export default async function Collection({ params }: Params) {
  const { locale, handle } = await params;
  const country = countryOfSegment(locale);
  const page = await CollectionPage({ handle, abconvert: await pageABConvert(country), country });
  return page ?? notFound();
}
