import { SEED_PRODUCTS } from '$lib/data/products.js';
import { PROMO } from '$lib/engine/pricing.js';
import { snapshot } from '$lib/server/inventory.js';
import { getStore } from '$lib/server/store.js';

export function load() {
  const store = getStore();
  const stockById = new Map(snapshot(store.inventory).map((row) => [row.productId, row]));
  const items = SEED_PRODUCTS.map((product) => ({
    id: product.id,
    slug: product.slug,
    title: product.title,
    available: stockById.get(product.id)?.available ?? 0,
    priceFen: product.basePriceFen
  }));
  return {
    items,
    promo: { thresholdFen: PROMO.thresholdFen, offFen: PROMO.offFen }
  };
}
