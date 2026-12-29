import { json } from '@sveltejs/kit';
import { release } from '$lib/server/inventory.js';
import { getStore } from '$lib/server/store.js';

export function POST(event) {
  const store = getStore();
  const orderId = event.params.id;
  const order = store.orders.get(orderId);

  if (!order) {
    return json({ error: { code: 'ORDER_NOT_FOUND' } }, { status: 404 });
  }

  if (order.status === 'cancelled') {
    return json({ order, released: false }, { status: 200 });
  }

  for (const line of order.lines) {
    release(store.inventory, line.productId, line.qty);
  }
  order.status = 'cancelled';

  return json({ order, released: true }, { status: 200 });
}
