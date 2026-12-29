export class InventoryError extends Error {
  constructor(code) {
    super(code);
    this.name = 'InventoryError';
    this.code = code;
  }
}

export function createInventory(products) {
  const list = products.map((p) => ({ id: p.id, label: p.title, avail: p.stock, res: 0 }));
  return { list };
}

function guard(inv, pid, qty, isRelease) {
  if (!Number.isInteger(qty) || qty <= 0) throw new InventoryError('INVALID_QTY');
  const row = inv.list.find((r) => r.id === pid);
  if (!row) throw new InventoryError('UNKNOWN_PRODUCT');
  if (!isRelease && row.avail < qty) throw new InventoryError('INSUFFICIENT_STOCK');
  if (isRelease && row.res < qty) throw new InventoryError('INVALID_RELEASE');
  return row;
}

export function reserve(inv, productId, qty) {
  const r = guard(inv, productId, qty, false);
  r.avail = r.avail - qty;
  r.res = r.res + qty;
  return { productId: r.id, available: r.avail, reserved: r.res };
}

export function release(inv, productId, qty) {
  const r = guard(inv, productId, qty, true);
  r.avail = r.avail + qty;
  r.res = r.res - qty;
  return { productId: r.id, available: r.avail, reserved: r.res };
}

export function snapshot(inv) {
  return inv.list
    .map((r) => ({ productId: r.id, title: r.label, available: r.avail, reserved: r.res }))
    .sort((x, y) => x.productId.localeCompare(y.productId, 'en'));
}
