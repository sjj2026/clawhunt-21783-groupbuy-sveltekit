import { json } from '@sveltejs/kit';
import { SEED_PRODUCTS } from '$lib/data/products.js';
import { quoteOrder } from '$lib/engine/pricing.js';
import { reserve, snapshot } from '$lib/server/inventory.js';
import { getStore } from '$lib/server/store.js';

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export async function POST(event) {
  let body;
  try {
    body = await event.request.json();
  } catch {
    return json(
      { error: { code: 'INVALID_REQUEST', message: 'request body must be valid JSON' } },
      { status: 400 }
    );
  }

  if (!isPlainObject(body) || !Array.isArray(body.items) || body.items.length === 0) {
    return json(
      { error: { code: 'INVALID_REQUEST', message: 'items must be a non-empty array' } },
      { status: 400 }
    );
  }

  for (const item of body.items) {
    if (!isPlainObject(item) || !Number.isInteger(item.qty) || item.qty < 1) {
      return json(
        { error: { code: 'INVALID_QTY', message: 'each item qty must be an integer >= 1' } },
        { status: 400 }
      );
    }
  }

  const knownIds = new Set(SEED_PRODUCTS.map((product) => product.id));
  for (const item of body.items) {
    if (!knownIds.has(item.productId)) {
      return json({ error: { code: 'UNKNOWN_PRODUCT', productId: item.productId } }, { status: 400 });
    }
  }

  const mergedMap = new Map();
  for (const item of body.items) {
    mergedMap.set(item.productId, (mergedMap.get(item.productId) ?? 0) + item.qty);
  }

  const store = getStore();
  const stockById = new Map(snapshot(store.inventory).map((row) => [row.productId, row]));
  for (const [productId, qty] of mergedMap.entries()) {
    const row = stockById.get(productId);
    if (!row || qty > row.available) {
      return json(
        {
          error: {
            code: 'INSUFFICIENT_STOCK',
            productId,
            message: `insufficient available stock for ${productId}`
          }
        },
        { status: 409 }
      );
    }
  }

  for (const [productId, qty] of mergedMap.entries()) {
    reserve(store.inventory, productId, qty);
  }

  const mergedItems = Array.from(mergedMap.entries()).map(([productId, qty]) => ({ productId, qty }));
  const quote = quoteOrder(store.products, mergedItems);
  const id = `O-${String(store.nextOrderSeq).padStart(4, '0')}`;
  store.nextOrderSeq += 1;

  const order = {
    id,
    lines: quote.lines,
    subtotalFen: quote.subtotalFen,
    discountFen: quote.discountFen,
    totalFen: quote.totalFen,
    status: 'reserved'
  };
  store.orders.set(id, order);

  return json({ order }, { status: 201 });
}
