export const PROMO = Object.freeze({ thresholdFen: 10000, offFen: 1200 });

export function tierPrice(product, qty) {
  if (!Number.isInteger(qty) || qty < 1) {
    throw new RangeError('qty must be a positive integer');
  }
  const matched = product.tiers.reduce((best, tier) => {
    if (qty < tier.minQty) return best;
    if (best === null || tier.minQty >= best.minQty) return tier;
    return best;
  }, null);
  return matched ? matched.unitPriceFen : product.basePriceFen;
}

export function quoteOrder(products, items) {
  if (!Array.isArray(items) || items.length === 0) {
    throw new RangeError('items must be a non-empty array');
  }
  for (const item of items) {
    if (
      item === null ||
      typeof item !== 'object' ||
      Array.isArray(item) ||
      !Number.isInteger(item.qty) ||
      item.qty < 1
    ) {
      throw new RangeError('each item requires an integer qty >= 1');
    }
  }

  const merged = new Map();
  for (const item of items) {
    merged.set(item.productId, (merged.get(item.productId) ?? 0) + item.qty);
  }

  const byId = new Map(products.map((p) => [p.id, p]));
  const lines = [];
  for (const [productId, qty] of merged.entries()) {
    const product = byId.get(productId);
    if (!product) {
      throw new Error(`UNKNOWN_PRODUCT: ${String(productId)}`);
    }
    const unitPriceFen = tierPrice(product, qty);
    lines.push({
      productId,
      title: product.title,
      qty,
      unitPriceFen,
      lineTotalFen: qty * unitPriceFen
    });
  }

  const subtotalFen = lines.reduce((sum, line) => sum + line.lineTotalFen, 0);
  const discountFen = subtotalFen >= PROMO.thresholdFen ? PROMO.offFen : 0;
  return {
    lines,
    subtotalFen,
    discountFen,
    totalFen: subtotalFen - discountFen
  };
}
