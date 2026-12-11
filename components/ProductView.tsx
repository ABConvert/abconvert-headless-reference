// The product page body.
import type { Metadata } from 'next';
import type { PageABConvert } from '@abconvert/headless';
import type { Country } from '@/lib/abconvert';
import type { Product } from '@/lib/shopify';
import { Price } from './Price';
import { AddToCart } from './AddToCart';
import { ProductViewed } from './ProductViewed';
import { ShopPayLink } from './ShopPayLink';

/** Canonical URLs come from the route params, never from the rewritten path. */
export function productMetadata(handle: string): Metadata {
  return { alternates: { canonical: `/products/${handle}` } };
}

export function ProductView({ product, country, abconvert }: { product: Product; country: Country; abconvert: PageABConvert }) {
  return (
    <div className="pdp">
      {product.image ? <img src={product.image.url} alt={product.image.altText ?? product.title} /> : <div className="placeholder" />}
      <div>
        <h1>{product.title}</h1>
        <ProductViewed productId={product.id} variantId={product.variantId} />
        <p className="pdp-price"><Price product={product} abconvert={abconvert} country={country} /></p>
        <p>{product.description}</p>
        <div className="buttons">
          <AddToCart productId={product.id} variantId={product.variantId} />
          <ShopPayLink variantId={product.variantId} />
        </div>
      </div>
    </div>
  );
}
