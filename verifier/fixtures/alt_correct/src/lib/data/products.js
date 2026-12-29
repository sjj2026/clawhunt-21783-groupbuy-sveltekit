// 山野集公开业务种子数据（纯数据，所有环境共享一致）
export const SEED_PRODUCTS = Object.freeze([
  {
    id: 'p-apple',
    slug: 'apple',
    title: '高山红富士苹果 2.5kg 装',
    basePriceFen: 2990,
    stock: 40,
    tiers: Object.freeze([
      Object.freeze({ minQty: 2, unitPriceFen: 2790 }),
      Object.freeze({ minQty: 5, unitPriceFen: 2490 })
    ])
  },
  {
    id: 'p-orange',
    slug: 'orange',
    title: '赣南脐橙礼盒 5kg',
    basePriceFen: 5600,
    stock: 30,
    tiers: Object.freeze([
      Object.freeze({ minQty: 2, unitPriceFen: 5200 }),
      Object.freeze({ minQty: 4, unitPriceFen: 4800 })
    ])
  },
  {
    id: 'p-tea',
    slug: 'tea',
    title: '明前高山云雾绿茶 100g',
    basePriceFen: 6800,
    stock: 20,
    tiers: Object.freeze([
      Object.freeze({ minQty: 2, unitPriceFen: 6300 }),
      Object.freeze({ minQty: 6, unitPriceFen: 5800 })
    ])
  },
  {
    id: 'p-rice',
    slug: 'rice',
    title: '东北五常大米 5kg',
    basePriceFen: 8800,
    stock: 15,
    tiers: Object.freeze([
      Object.freeze({ minQty: 2, unitPriceFen: 8200 }),
      Object.freeze({ minQty: 3, unitPriceFen: 7600 })
    ])
  },
  {
    id: 'p-honey',
    slug: 'honey',
    title: '秦岭土蜂蜜 500g 两瓶礼盒',
    basePriceFen: 12800,
    stock: 8,
    tiers: Object.freeze([
      Object.freeze({ minQty: 2, unitPriceFen: 11800 })
    ])
  }
]);

export function cloneSeedProducts() {
  return SEED_PRODUCTS.map((p) => ({
    id: p.id,
    slug: p.slug,
    title: p.title,
    basePriceFen: p.basePriceFen,
    stock: p.stock,
    tiers: p.tiers.map((t) => ({ minQty: t.minQty, unitPriceFen: t.unitPriceFen }))
  }));
}
