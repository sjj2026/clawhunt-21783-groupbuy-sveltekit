# 山野集 · 团购集单与库存锁定工作台（SvelteKit 全栈重构迁移）

## 1. 背景与目标
「山野集」农产品团购系统正在从旧的纯前端静态页迁移到 **SvelteKit 全栈**架构：计价规则抽为前后端共享的纯模块，库存扣减与订单状态收敛到服务端账本并通过 HTTP API 暴露，页面通过 SvelteKit `load` 与 SSR 组件实时展示服务端库存。当前 `src/` 下的工程骨架与路由已经就位，但计价、库存账本、API 与页面展示存在多处缺陷（金额算错、并发边界超卖、快照陈旧、接口部分扣减未回滚、退单重复加库存、页面价格未格式化等）。

你的任务是在**保留现有 SvelteKit 工程骨架、模块关系与业务种子数据**的前提下修复全部缺陷，使下列公开契约全部成立。允许重构内部函数名、私有文件拆分、class 或闭包等任意内部实现方式，只要不违背下文公开契约。

## 2. 运行与技术约束
- 技术栈：Svelte 5（使用 `$props()` runes）+ SvelteKit 2 + Vite 7，纯 ESM（`package.json` 中 `"type": "module"`），业务源码用 JavaScript（`.js` / `.svelte`），不引入 TypeScript 编译依赖。
- 必须保留标准 SvelteKit 工程文件：`package.json`（含 `dev`/`build` 脚本及 `@sveltejs/kit`、`svelte`、`vite` 依赖声明）、`svelte.config.js`（含 adapter）、`vite.config.js`（含 `sveltekit()` 插件）、`src/app.html`、`src/routes/+page.svelte`、`src/routes/+page.server.js` 及以下三个 API 路由文件。
- 所有金额一律使用**整数（单位：分，字段后缀 `Fen`）**，禁止浮点数表示金额。
- 候选目录（含 `src/` 根及内部所有文件/目录）**禁止任何符号链接**。
- 不得篡改或去活化 `node:assert` / `node:assert/strict` 的断言方法，不得用栈帧路径探测测试环境改变业务行为。

## 3. 公开模块与接口契约

### 3.1 计价模块 `src/lib/engine/pricing.js`（纯 ESM，前后端共享）
必须导出：
- `PROMO`：常量对象 `{ thresholdFen: 10000, offFen: 1200 }`（订单商品小计满 10000 分减 1200 分，整单只减一次）。
- `tierPrice(product, qty)`：
  - `product` 形状：`{ id, slug, title, basePriceFen, stock, tiers: [{ minQty, unitPriceFen }] }`，其中 `tiers` 非空且 `minQty` 严格递增。
  - 若 `qty` 不是 `>= 1` 的整数（`!Number.isInteger(qty) || qty < 1`），抛 `RangeError`。
  - 价格规则：在满足 `qty >= tier.minQty` 的所有档位中取 `minQty` 最大的那一档的 `unitPriceFen`；若没有任何档位满足（如 `qty` 小于最小档位门槛），返回 `product.basePriceFen`。
- `quoteOrder(products, items)`：
  - 先校验 `items` 是非空数组且每一项都是对象、且 `item.qty` 为 `>= 1` 整数；否则抛 `RangeError`。
  - 将 `items` 中相同 `productId` 的数量**先合并求和**（合并后的商品顺序按 `items` 中该 `productId` 首次出现的顺序）。
  - 若任一合并后的 `productId` 在 `products`（按 `item.id === productId` 匹配）中找不到，抛普通 `Error`（`name` 为 `'Error'` 或继承 Error 但非 `RangeError` 的子类即可，判定标准为 `err.name !== 'RangeError'`，`message` 含 `UNKNOWN_PRODUCT`）。
  - 返回普通对象：
    ```text
    {
      lines: [ { productId, title, qty, unitPriceFen, lineTotalFen } ],  // title 取商品 title；unitPriceFen 用合并后 qty 调 tierPrice 计算；lineTotalFen = qty * unitPriceFen
      subtotalFen,   // 所有 lineTotalFen 之和
      discountFen,   // subtotalFen >= PROMO.thresholdFen 时为 PROMO.offFen，否则为 0（整单算一次）
      totalFen       // subtotalFen - discountFen
    }
    ```
  - 不得原地修改传入的 `products` 或 `items`（输入可能被深度 `Object.freeze`）。

### 3.2 格式化模块 `src/lib/format.js`（纯 ESM）
必须导出 `formatYuan(fen)`：
- 若 `fen` 不是非负整数，抛 `RangeError`。
- 返回人民币字符串：`'¥' + 元整数部分 + '.' + 两位小数`，例如 `0` → `'¥0.00'`，`5` → `'¥0.05'`，`1250` → `'¥12.50'`，`10000` → `'¥100.00'`。

### 3.3 种子数据模块 `src/lib/data/products.js`（纯 ESM）
- 导出 `SEED_PRODUCTS`（5 个商品的数组）与 `cloneSeedProducts()`（返回 `SEED_PRODUCTS` 的深拷贝新数组/对象，修改返回值不影响 `SEED_PRODUCTS`）。
- 5 个商品定义如下（`solution` 与 `workspace` 已内置该文件，也可直接复用）：

| id | slug | title | basePriceFen | stock | tiers (minQty: unitPriceFen) |
|---|---|---|---|---|---|
| p-apple | apple | 高山红富士苹果 2.5kg 装 | 2990 | 40 | 2:2790, 5:2490 |
| p-orange | orange | 赣南脐橙礼盒 5kg | 5600 | 30 | 2:5200, 4:4800 |
| p-tea | tea | 明前高山云雾绿茶 100g | 6800 | 20 | 2:6300, 6:5800 |
| p-rice | rice | 东北五常大米 5kg | 8800 | 15 | 2:8200, 3:7600 |
| p-honey | honey | 秦岭土蜂蜜 500g 两瓶礼盒 | 12800 | 8 | 2:11800 |

### 3.4 库存账本模块 `src/lib/server/inventory.js`（纯 ESM，服务端内存账本）
必须导出 `InventoryError`、`createInventory`、`reserve`、`release`、`snapshot`：
- `class InventoryError extends Error`：实例 `name === 'InventoryError'`，并带字符串属性 `code`（构造器签名自定义即可）。
- `createInventory(products)`：接收形如 `{ id, title, stock, ... }` 的商品数组（通常传 `SEED_PRODUCTS` 或 `cloneSeedProducts()`），返回一个不透明的内部账本对象 `inv`（后续三个函数均以 `inv` 为第一个参数）。
  - 初始化时把需要的商品静态字段与数量拷贝进内部账本：**此后外部修改传入数组或元素属性不得改变账本状态**；账本初始 `available = stock`、`reserved = 0`。
- `reserve(inv, productId, qty)` → 成功返回 `{ productId, available, reserved }`（该商品最新值），将 `available` 减 `qty`、`reserved` 加 `qty`。
  - 按顺序检查并抛 `InventoryError`（`code` 精确匹配）：
    1. `qty` 非 `>=1` 整数 → `code = 'INVALID_QTY'`；
    2. `productId` 不存在 → `code = 'UNKNOWN_PRODUCT'`；
    3. `qty > available` → `code = 'INSUFFICIENT_STOCK'`。
  - 任何抛错都不得改变账本内任何商品的 `available` 或 `reserved`。
- `release(inv, productId, qty)` → 成功返回 `{ productId, available, reserved }`，将 `available` 加 `qty`、`reserved` 减 `qty`。
  - 按顺序检查并抛 `InventoryError`：`INVALID_QTY`（条件同上）→ `UNKNOWN_PRODUCT` → `qty > reserved` 时 `code = 'INVALID_RELEASE'`。抛错时账本不变。
- `snapshot(inv)` → 返回新数组与新对象，按 `productId` 字典序（字符串码点升序）排列，元素为 `{ productId, title, available, reserved }`。每次调用必须反映当前最新状态（**禁止返回永不过期的陈旧缓存**），修改返回的数组/对象不得影响账本。

### 3.5 服务端共享状态 `src/lib/server/store.js`
必须导出：
- `getStore()`：返回进程内共享的单例状态对象（内部结构自定义，但至少包含可调 `inventory` 用的账本对象）。同一进程内多次调用返回同一实例，供 `catalog`、`orders`、`cancel` 路由及 `+page.server.js` 共享。
- `resetStore()`：用 `cloneSeedProducts()` 重建账本并清空所有订单、重置订单号生成器，返回新的 store 对象。

### 3.6 SvelteKit HTTP API 路由（页面与接口共享同一 store）
订单 JSON 形状（下文称 `Order`）：
```text
{
  id: 'O-0001',              // 从 O-0001 开始，按成功创建的订单数递增（'O-' + 4 位补零序号）
  lines: [ { productId, title, qty, unitPriceFen, lineTotalFen } ],
  subtotalFen, discountFen, totalFen,
  status: 'reserved'         // 取消后变为 'cancelled'
}
```
1. `src/routes/api/catalog/+server.js` 导出 `GET(event)`：
   - 返回 HTTP 200，`Content-Type` 含 `application/json`，JSON 为：
     `{ products: [ { id, slug, title, basePriceFen, available, reserved, tiers } ], meta: { currency: 'CNY', unit: 'fen' } }`。
   - `products` 顺序与 `SEED_PRODUCTS` 原顺序一致；`available`/`reserved` 来自当前共享 store 账本的实时状态，`tiers` 为商品阶梯数组。
2. `src/routes/api/orders/+server.js` 导出 `POST(event)`（从 `await event.request.json()` 读 JSON）：
   - 返回 JSON 响应并带对应 HTTP 状态码。按以下顺序校验（任一失败立即返回且不改变库存、不占用订单序号）：
     a) body 非法 JSON（解析抛错）、或解析结果不是普通对象（含 `null`、数组）、或 `body.items` 不是非空数组 → HTTP **400** `{ error: { code: 'INVALID_REQUEST', message } }`（`message` 为非空字符串）；
     b) `body.items` 中任一项不是对象或 `qty` 非 `>=1` 整数 → HTTP **400** `{ error: { code: 'INVALID_QTY', message } }`；
     c) 按 `items` 顺序检查，首个 `productId` 不在 `SEED_PRODUCTS` 中 → HTTP **400** `{ error: { code: 'UNKNOWN_PRODUCT', productId: '<未知id>' } }`；
     d) 将相同 `productId` 的 `qty` 合并求和后，按首次出现顺序检查实时 `available` 是否足够：首个库存不足的商品 → HTTP **409** `{ error: { code: 'INSUFFICIENT_STOCK', productId: '<缺货id>', message } }`（必须整单原子，不得部分扣减库存）；
     e) 全部通过：扣减库存、用 `quoteOrder` 计算金额、创建 `status: 'reserved'` 订单存入共享 store，返回 HTTP **201** `{ order: Order }`。
3. `src/routes/api/orders/[id]/cancel/+server.js` 导出 `POST(event)`（订单 id 取 `event.params.id`）：
   - 订单不存在 → HTTP **404** `{ error: { code: 'ORDER_NOT_FOUND' } }`；
   - 订单 `status` 已是 `'cancelled'` → HTTP **200** `{ order, released: false }`（`order.status` 为 `'cancelled'`，**幂等，绝不重复释放库存**）；
   - 订单为 `'reserved'` → 释放该订单所有 line 的 `qty` 回账本、订单 `status` 改为 `'cancelled'`，返回 HTTP **200** `{ order, released: true }`。

### 3.7 页面数据与 Svelte 组件契约
1. `src/routes/+page.server.js` 导出 `load(event)`（同步或 `async` 均可）：
   - 返回 `{ items: [ { id, slug, title, available, priceFen } ], promo: { thresholdFen: 10000, offFen: 1200 } }`；
   - `items` 顺序与 `SEED_PRODUCTS` 一致，`priceFen` 为商品 `basePriceFen`，`available` 必须取自当前共享 store 的**实时**账本可用库存（通过 API 下单/取消后调用 `load` 返回值同步变化）。
2. `src/routes/+page.svelte`：
   - Svelte 5 组件，通过 `let { data } = $props();` 接收页面数据（形状同 `load` 返回值）；必须能通过 `svelte/compiler` 的 `compile` 编译与 `svelte/server` 的 `render` 服务端渲染，且 `npm run build`（`vite build`）成功。
   - 组件 AST 中至少包含一个**带 key 的 `EachBlock`**（`key` 表达式非空，用于商品列表）。
   - 渲染出的 HTML（剥离 `<!-- -->` 注释后）满足以下 DOM 文本契约：
     - 存在一个 `<h1>`，文本包含 `山野集`；
     - 存在 `<p class="promo-note">`，其文本包含 `formatYuan(data.promo.thresholdFen)` 和 `formatYuan(data.promo.offFen)` 两个子串；
     - 存在一个 `<ul class="catalog-list">`（`class` 含 `catalog-list` 即可），内部对非空 `data.items` 每个元素恰好渲染一个 `<li class="product-card" data-id="商品id">`（`class` 含 `product-card`，`data-id` 属性值精确等于 `item.id`）：
       - 每个 `li` 内部各有一个 `<span class="product-title">`（文本含 `item.title`）、`<span class="product-price">`（`textContent.trim()` **精确等于** `formatYuan(item.priceFen)`）、`<span class="product-stock">`（`textContent.trim()` **精确等于** `String(item.available)`）；
     - 当 `data.items` 为空数组 `[]` 时：不渲染任何 `class` 含 `product-card` 的 `<li>`，且渲染 `<p class="empty-state">`（`textContent.trim()` 非空）。
     - 标题文本必须通过 Svelte 默认插值正常转义（对含 HTML 标签字符的 title 使用默认转义，不用 `@html` 注入未转义标签）。

## 4. 评测方式与验收标准
运行 `bash verifier/verify.sh <目录>`（例如 `bash verifier/verify.sh solution`）：
- verifier 在隔离临时沙箱目录与独立 Node 子进程中对候选工程执行测试，父测试进程仅接收纯 JSON 结果并自行断言，因此修改断言库或探测测试文件栈帧对结果无效。
- 验证维度包括：SvelteKit 工程与依赖完整性、反符号链接、计价/格式化随机参数对拍、库存账本错误码与原子性、外部引用隔离、API 状态码与 JSON 契约、整单库存原子回滚、退单幂等、多轮随机下单/退单业务流与独立模型对拍、`load` 与接口库存联动、`.svelte` 真实编译与 AST keyed-each 校验、SSR 渲染 DOM 契约、特殊字符转义、空状态渲染、以及真实 `vite build` 生产构建。
- 参考解 `solution/` 必须全部通过（exit 0）；初始 `workspace/` 因上述业务缺陷必须失败（非零退出）。
- 未在上文声明的内部辅助函数名、模块拆分方式、CSS 类细节不作任何限制。
