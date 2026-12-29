import { json } from '@sveltejs/kit';
import { getStore, cancelOrderById } from '$lib/server/store.js';

export function POST(event) {
  const id = event.params && event.params.id;
  const res = cancelOrderById(getStore(), id);
  if (!res.ok) {
    return json({ error: { code: 'ORDER_NOT_FOUND', message: 'order not found: ' + id } }, { status: 404 });
  }
  return json({ order: res.order, released: res.released }, { status: 200 });
}
