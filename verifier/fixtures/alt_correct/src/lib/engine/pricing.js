export const PROMO = { thresholdFen: 10000, offFen: 1200 };

export function tierPrice(product, qty) {
  if (!Number.isInteger(qty) || qty <= 0) throw new RangeError('qty');
  const hit = [...product.tiers].reverse().find((t) => t.minQty <= qty);
  return hit ? hit.unitPriceFen : product.basePriceFen;
}

export function quoteOrder(products, items) {
  if (!Array.isArray(items) || items.length === 0 || items.some((x) => !x || !Number.isInteger(x.qty) || x.qty <= 0)) {
    throw new RangeError('items');
  }
  const seen = [];
  items.forEach((it) => {
    if (!seen.includes(it.productId)) seen.push(it.productId);
  });
  let subtotal = 0;
  const lines = seen.map((pid) => {
    const p = products.find((x) => x.id === pid);
    if (!p) throw new Error('UNKNOWN_PRODUCT ' + pid);
    const qty = items.filter((x) => x.productId === pid).reduce((acc, x) => acc + x.qty, 0);
    const unitPriceFen = tierPrice(p, qty);
    const lineTotalFen = unitPriceFen * qty;
    subtotal += lineTotalFen;
    return { productId: pid, title: p.title, qty, unitPriceFen, lineTotalFen };
  });
  const discountFen = subtotal >= PROMO.thresholdFen ? PROMO.offFen : 0;
  return { lines, subtotalFen: subtotal, discountFen, totalFen: subtotal - discountFen };
}
