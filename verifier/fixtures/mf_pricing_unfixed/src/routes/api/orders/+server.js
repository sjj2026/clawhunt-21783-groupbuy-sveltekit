import { json } from '@sveltejs/kit';
import { getStore, createOrderForItems } from '$lib/server/store.js';

export async function POST(event) {
  let body;
  try {
    body = await event.request.json();
  } catch {
    return json({ error: { code: 'INVALID_REQUEST', message: 'invalid JSON body' } }, { status: 400 });
  }
  if (!body || typeof body !== 'object' || Array.isArray(body) || !Array.isArray(body.items) || body.items.length === 0) {
    return json({ error: { code: 'INVALID_REQUEST', message: 'items must be a non-empty array' } }, { status: 400 });
  }
  for (const it of body.items) {
    if (!it || typeof it !== 'object' || !Number.isInteger(it.qty) || it.qty < 1) {
      return json({ error: { code: 'INVALID_QTY', message: 'qty must be a positive integer' } }, { status: 400 });
    }
  }
  const res = createOrderForItems(getStore(), body.items);
  if (!res.ok) {
    const message = res.code === 'UNKNOWN_PRODUCT' ? 'unknown product ' + res.productId : 'insufficient stock for ' + res.productId;
    return json({ error: { code: res.code, message, ...(res.productId ? { productId: res.productId } : {}) } }, { status: res.status });
  }
  return json({ order: res.order }, { status: 201 });
}
