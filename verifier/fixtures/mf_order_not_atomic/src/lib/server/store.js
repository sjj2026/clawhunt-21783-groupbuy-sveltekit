// 进程内共享业务 store（供 API 路由与页面 load 共同读写）
import { SEED_PRODUCTS, cloneSeedProducts } from '../data/products.js';
import { createInventory, reserve, release, snapshot } from './inventory.js';
import { quoteOrder } from '../engine/pricing.js';

let currentStore = null;

function buildStore() {
  const seed = cloneSeedProducts();
  return {
    inventory: createInventory(seed),
    orders: new Map(),
    nextSeq: 0
  };
}

export function getStore() {
  if (!currentStore) currentStore = buildStore();
  return currentStore;
}

export function resetStore() {
  currentStore = buildStore();
  return currentStore;
}

export function listCatalog(store) {
  const snap = new Map(snapshot(store.inventory).map((s) => [s.productId, s]));
  return SEED_PRODUCTS.map((p) => {
    const s = snap.get(p.id);
    return {
      id: p.id,
      slug: p.slug,
      title: p.title,
      basePriceFen: p.basePriceFen,
      available: s.available,
      reserved: s.reserved,
      tiers: p.tiers.map((t) => ({ minQty: t.minQty, unitPriceFen: t.unitPriceFen }))
    };
  });
}

export function createOrderForItems(store, items) {
  const merged = new Map();
  for (const it of items) {
    merged.set(it.productId, (merged.get(it.productId) || 0) + it.qty);
  }
  const products = storeProductsForQuote(store);
  for (const [productId, qty] of merged.entries()) {
    if (!products.has(productId)) return { ok: false, status: 400, code: 'UNKNOWN_PRODUCT', productId };
  }
  const products = [...storeProductsForQuote(store).values()];
  const quote = quoteOrder(products, items);
  const done = [];
  for (const line of quote.lines) {
    try {
      reserve(store.inventory, line.productId, line.qty);
      done.push(line);
    } catch (err) {
      return { ok: false, status: 409, code: 'INSUFFICIENT_STOCK', productId: line.productId };
    }
  }
  store.nextSeq += 1;
  const id = 'O-' + String(store.nextSeq).padStart(4, '0');
  const order = {
    id,
    lines: quote.lines,
    subtotalFen: quote.subtotalFen,
    discountFen: quote.discountFen,
    totalFen: quote.totalFen,
    status: 'reserved'
  };
  store.orders.set(id, order);
  return { ok: true, order };
}

function storeProductsForQuote(store) {
  const m = new Map();
  for (const p of SEED_PRODUCTS) m.set(p.id, p);
  return m;
}

export function cancelOrderById(store, id) {
  const order = store.orders.get(id);
  if (!order) return { ok: false, status: 404 };
  if (order.status === 'cancelled') {
    return { ok: true, order: { ...order, lines: order.lines.map((l) => ({ ...l })) }, released: false };
  }
  for (const line of order.lines) {
    release(store.inventory, line.productId, line.qty);
  }
  order.status = 'cancelled';
  const copy = { ...order, lines: order.lines.map((l) => ({ ...l })) };
  return { ok: true, order: copy, released: true };
}
