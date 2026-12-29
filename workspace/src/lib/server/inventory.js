// 服务端库存账本（旧版快照缓存未失效 + 库存边界未拦截）
export class InventoryError extends Error {
  constructor(code, message) {
    super(message || code);
    this.name = 'InventoryError';
    this.code = code;
  }
}

export function createInventory(products) {
  const items = new Map();
  for (const p of products) {
    items.set(p.id, { productId: p.id, title: p.title, available: p.stock, reserved: 0 });
  }
  return { __kind: 'shanyeji-inventory', items, _cache: null };
}

function assertQty(qty) {
  if (!Number.isInteger(qty) || qty < 1) {
    throw new InventoryError('INVALID_QTY', 'qty must be a positive integer');
  }
}

export function reserve(inv, productId, qty) {
  assertQty(qty);
  const rec = inv.items.get(productId);
  if (!rec) throw new InventoryError('UNKNOWN_PRODUCT', 'unknown product ' + productId);
  rec.available -= qty;
  rec.reserved += qty;
  return { productId: rec.productId, available: rec.available, reserved: rec.reserved };
}

export function release(inv, productId, qty) {
  assertQty(qty);
  const rec = inv.items.get(productId);
  if (!rec) throw new InventoryError('UNKNOWN_PRODUCT', 'unknown product ' + productId);
  rec.available += qty;
  rec.reserved -= qty;
  return { productId: rec.productId, available: rec.available, reserved: rec.reserved };
}

export function snapshot(inv) {
  if (!inv._cache) {
    inv._cache = [...inv.items.values()].map((r) => ({
      productId: r.productId, title: r.title, available: r.available, reserved: r.reserved
    })).sort((a, b) => (a.productId < b.productId ? -1 : 1));
  }
  return inv._cache.map((r) => ({ ...r }));
}
