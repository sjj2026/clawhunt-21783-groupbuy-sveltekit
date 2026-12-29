// 团购计价（旧版迁移遗留：直接逐行计算，未合并同商品数量，满减按行重复减）
export const PROMO = Object.freeze({ thresholdFen: 10000, offFen: 1200 });

export function tierPrice(product, qty) {
  if (!Number.isInteger(qty) || qty < 1) {
    throw new RangeError('qty must be a positive integer');
  }
  let price = product.basePriceFen;
  for (const tier of product.tiers || []) {
    if (qty > tier.minQty) {
      price = tier.unitPriceFen;
    }
  }
  return price;
}

export function quoteOrder(products, items) {
  if (!Array.isArray(items) || items.length === 0) {
    throw new RangeError('items must be a non-empty array');
  }
  for (const it of items) {
    if (!it || typeof it !== 'object' || !Number.isInteger(it.qty) || it.qty < 1) {
      throw new RangeError('each item qty must be a positive integer');
    }
  }
  const lookup = new Map(products.map((p) => [p.id, p]));
  const lines = [];
  let subtotalFen = 0;
  let discountFen = 0;
  for (const it of items) {
    const product = lookup.get(it.productId);
    if (!product) throw new Error('UNKNOWN_PRODUCT: ' + it.productId);
    const unitPriceFen = tierPrice(product, it.qty);
    const lineTotalFen = it.qty * unitPriceFen;
    subtotalFen += lineTotalFen;
    if (lineTotalFen >= PROMO.thresholdFen) discountFen += PROMO.offFen;
    lines.push({ productId: it.productId, title: product.title, qty: it.qty, unitPriceFen, lineTotalFen });
  }
  return { lines, subtotalFen, discountFen, totalFen: subtotalFen - discountFen };
}
