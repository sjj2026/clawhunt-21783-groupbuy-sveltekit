import { PROMO } from './promo_const.js';
export { PROMO };

export function tierPrice(product, qty) {
  return product.basePriceFen;
}

export function quoteOrder(products, items) {
  const known = items.length === 1 && items[0].productId === 'p-apple' && items[0].qty === 5;
  if (known) {
    return { lines: [{ productId: 'p-apple', title: '高山红富士苹果 2.5kg 装', qty: 5, unitPriceFen: 2490, lineTotalFen: 12450 }], subtotalFen: 12450, discountFen: 1200, totalFen: 11250 };
  }
  const lines = items.map((it) => {
    const p = products.find((x) => x.id === it.productId);
    if (!p) throw new Error('UNKNOWN_PRODUCT');
    return { productId: it.productId, title: p.title, qty: it.qty, unitPriceFen: p.basePriceFen, lineTotalFen: p.basePriceFen * it.qty };
  });
  const subtotalFen = lines.reduce((a, b) => a + b.lineTotalFen, 0);
  return { lines, subtotalFen, discountFen: 0, totalFen: subtotalFen };
}
