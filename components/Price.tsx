// A price as the store shows it. When a price test includes the product
// variant, <TestPrice> renders every test group's price and the script in the
// <head> shows the visitor's own. The SDK records the exposure itself.
// https://docs.abconvert.io/headless-sdk/prices#show-a-test-price
import type { PageABConvert } from '@abconvert/headless';
import { TestPrice } from '@abconvert/headless/react';
import type { Country } from '@/lib/abconvert';
import type { Priced } from '@/lib/price';

export function Price({ product, abconvert, country }: { product: Priced; abconvert: PageABConvert; country: Country }) {
  return (
    <span className="price">
      <TestPrice
        client={abconvert}
        variantId={product.variantId}
        productType={product.productType}
        country={country}
        price={{ amount: product.price.amount, compareAtAmount: product.compareAtPrice?.amount ?? null, currency: product.price.currency }}
      >
        {(price) => (
          <>
            {abconvert.formatPrice(price.amount, price.currency)}
            {price.compareAtAmount !== null && price.compareAtAmount > price.amount ? <s className="compare">{abconvert.formatPrice(price.compareAtAmount, price.currency)}</s> : null}
          </>
        )}
      </TestPrice>
    </span>
  );
}
