import { getStore, listCatalog } from '$lib/server/store.js';
import { PROMO } from '$lib/engine/pricing.js';

export function load() {
  const products = listCatalog(getStore());
  return {
    items: products.map((p) => ({
      id: p.id,
      slug: p.slug,
      title: p.title,
      available: p.available,
      priceFen: p.basePriceFen
    })),
    promo: { thresholdFen: PROMO.thresholdFen, offFen: PROMO.offFen }
  };
}
