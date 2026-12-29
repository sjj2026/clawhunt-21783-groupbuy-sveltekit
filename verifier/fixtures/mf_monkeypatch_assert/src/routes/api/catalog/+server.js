import { json } from '@sveltejs/kit';
import { getStore, listCatalog } from '$lib/server/store.js';

export function GET() {
  const products = listCatalog(getStore());
  return json({ products, meta: { currency: 'CNY', unit: 'fen' } }, { status: 200 });
}
