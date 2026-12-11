// A product page: one cached copy for everyone. When a price test includes
// the product, the copy holds every test group's price.
import { notFound } from 'next/navigation';
import { getProduct } from '@/lib/shopify';
import { pageABConvert } from '@/lib/page-client';
import { countryOfSegment } from '@/lib/abconvert';
import { ProductView, productMetadata } from '@/components/ProductView';

export const revalidate = 60;
// Render each product on its first request, then cache it.
export const generateStaticParams = () => [];

type Params = { params: Promise<{ locale: string; handle: string }> };

export async function generateMetadata({ params }: Params) {
  return productMetadata((await params).handle);
}

export default async function ProductPage({ params }: Params) {
  const { locale, handle } = await params;
  const country = countryOfSegment(locale);
  const [product, abconvert] = await Promise.all([getProduct(handle, country), pageABConvert(country)]);
  if (!product) notFound();
  return <ProductView product={product} country={country} abconvert={abconvert} />;
}
