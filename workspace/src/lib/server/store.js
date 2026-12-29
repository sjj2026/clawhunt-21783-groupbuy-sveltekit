// 共享业务 store（旧版下单逐件先扣后校验导致部分扣减，退单不幂等，页面读静态库存）
import { SEED_PRODUCTS, cloneSeedProducts } from '../data/products.js';
import { createInventory, reserve, release } from './inventory.js';

let currentStore = null;

function buildStore() {
  return {
    inventory: createInventory(cloneSeedProducts()),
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
  return SEED_PRODUCTS.map((p) => ({
    id: p.id, slug: p.slug, title: p.title, basePriceFen: p.basePriceFen,
    available: p.stock, reserved: 0,
    tiers: p.tiers.map((t) => ({ minQty: t.minQty, unitPriceFen: t.unitPriceFen }))
  }));
}

export function createOrderForItems(store, items) {
  const done = [];
  for (const it of items) {
    const p = SEED_PRODUCTS.find((x) => x.id === it.productId);
    if (!p) return { ok: false, status: 400, code: 'UNKNOWN_PRODUCT', productId: it.productId };
    try {
      reserve(store.inventory, it.productId, it.qty);
      done.push(it);
    } catch (err) {
      return { ok: false, status: 409, code: 'INSUFFICIENT_STOCK', productId: it.productId };
    }
  }
  store.nextSeq += 1;
  const id = 'O-' + String(store.nextSeq).padStart(4, '0');
  const lines = items.map((it) => {
    const p = SEED_PRODUCTS.find((x) => x.id === it.productId);
    return { productId: it.productId, title: p.title, qty: it.qty, unitPriceFen: p.basePriceFen, lineTotalFen: it.qty * p.basePriceFen };
  });
  const subtotalFen = lines.reduce((s, l) => s + l.lineTotalFen, 0);
  const order = { id, lines, subtotalFen, discountFen: 0, totalFen: subtotalFen, status: 'reserved' };
  store.orders.set(id, order);
  return { ok: true, order };
}

export function cancelOrderById(store, id) {
  const order = store.orders.get(id);
  if (!order) return { ok: false, status: 404 };
  for (const line of order.lines) release(store.inventory, line.productId, line.qty);
  order.status = 'cancelled';
  return { ok: true, order: { ...order }, released: true };
}
