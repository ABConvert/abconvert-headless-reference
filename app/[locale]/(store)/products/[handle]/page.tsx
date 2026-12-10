// A product page: one cached copy for everyone. When a price test includes
// the product, the copy holds every test group's price.
import { notFound } from 'next/navigation';
import { getProduct } from '@/lib/shopify';
import { pageABConvert } from '@/lib/page-client';
import { ProductView, productMetadata } from '@/components/ProductView';

export const revalidate = 60;
// Render each product on its first request, then cache it.
export const generateStaticParams = () => [];

type Params = { params: Promise<{ handle: string }> };

export async function generateMetadata({ params }: Params) {
  return productMetadata((await params).handle);
}

export default async function ProductPage({ params }: Params) {
  const [product, abconvert] = await Promise.all([getProduct((await params).handle, 'US'), pageABConvert()]);
  if (!product) notFound();
  return <ProductView product={product} country="US" abconvert={abconvert} />;
}
