export class InventoryError extends Error {
  constructor(code, message) {
    super(message ?? code);
    this.name = 'InventoryError';
    this.code = code;
  }
}

class StockLedger {
  #records = new Map();

  constructor(products) {
    for (const product of products) {
      this.#records.set(product.id, {
        productId: product.id,
        title: product.title,
        available: product.stock,
        reserved: 0
      });
    }
  }

  adjustReserve(productId, qty, direction) {
    if (!Number.isInteger(qty) || qty < 1) {
      throw new InventoryError('INVALID_QTY', 'qty must be an integer >= 1');
    }
    const record = this.#records.get(productId);
    if (!record) {
      throw new InventoryError('UNKNOWN_PRODUCT', `unknown product: ${String(productId)}`);
    }
    if (direction === 1) {
      if (qty > record.available) {
        throw new InventoryError('INSUFFICIENT_STOCK', `insufficient stock for ${productId}`);
      }
      record.available -= qty;
      record.reserved += qty;
    } else {
      if (qty > record.reserved) {
        throw new InventoryError('INVALID_RELEASE', `cannot release ${qty} for ${productId}`);
      }
      record.available += qty;
      record.reserved -= qty;
    }
    return {
      productId: record.productId,
      available: record.available,
      reserved: record.reserved
    };
  }

  toSnapshot() {
    return Array.from(this.#records.values())
      .map((record) => ({
        productId: record.productId,
        title: record.title,
        available: record.available,
        reserved: record.reserved
      }))
      .sort((a, b) => (a.productId < b.productId ? -1 : a.productId > b.productId ? 1 : 0));
  }
}

export function createInventory(products) {
  return new StockLedger(products);
}

export function reserve(inv, productId, qty) {
  return inv.adjustReserve(productId, qty, 1);
}

export function release(inv, productId, qty) {
  return inv.adjustReserve(productId, qty, -1);
}

export function snapshot(inv) {
  return inv.toSnapshot();
}
