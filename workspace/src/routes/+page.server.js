import { SEED_PRODUCTS } from '$lib/data/products.js';
import { PROMO } from '$lib/engine/pricing.js';

export function load() {
  return {
    items: SEED_PRODUCTS.map((p) => ({
      id: p.id, slug: p.slug, title: p.title, available: p.stock, priceFen: p.basePriceFen
    })),
    promo: { thresholdFen: PROMO.thresholdFen, offFen: PROMO.offFen }
  };
}
