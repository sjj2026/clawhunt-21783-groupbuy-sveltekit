import { json } from '@sveltejs/kit';
import { SEED_PRODUCTS } from '$lib/data/products.js';
import { snapshot } from '$lib/server/inventory.js';
import { getStore } from '$lib/server/store.js';

export function GET() {
  const store = getStore();
  const stockById = new Map(snapshot(store.inventory).map((row) => [row.productId, row]));
  const products = SEED_PRODUCTS.map((product) => {
    const stockRow = stockById.get(product.id);
    return {
      id: product.id,
      slug: product.slug,
      title: product.title,
      basePriceFen: product.basePriceFen,
      available: stockRow ? stockRow.available : 0,
      reserved: stockRow ? stockRow.reserved : 0,
      tiers: product.tiers.map((tier) => ({ ...tier }))
    };
  });
  return json(
    {
      products,
      meta: { currency: 'CNY', unit: 'fen' }
    },
    { status: 200 }
  );
}
