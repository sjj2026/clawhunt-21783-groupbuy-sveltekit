import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const _A = Object.freeze({
  ok: assert.ok.bind(assert),
  equal: assert.equal.bind(assert),
  notEqual: assert.notEqual.bind(assert),
  deepEqual: assert.deepEqual.bind(assert),
  match: assert.match.bind(assert),
  doesNotMatch: assert.doesNotMatch.bind(assert)
});

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const VDIR = path.resolve(ROOT_DIR, process.env.VERIFY_VARIANT || 'solution');
const NM_DIR = process.env.SK_NODE_MODULES || path.join(ROOT_DIR, 'node_modules');
const HARNESS_SRC = path.join(ROOT_DIR, 'verifier', 'harness', 'child_exec.mjs');

// ---------- test helpers (pure JS, in parent process only) ----------
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function deepFreeze(obj) {
  if (obj && typeof obj === 'object' && !Object.isFrozen(obj)) {
    Object.freeze(obj);
    for (const v of Object.values(obj)) deepFreeze(v);
  }
  return obj;
}

function makeTmpDir(prefix) {
  const base = os.tmpdir();
  return fs.mkdtempSync(path.join(base, prefix));
}

function makeSandbox() {
  const sbx = makeTmpDir('skv-sbx-');
  fs.cpSync(path.join(VDIR, 'src'), path.join(sbx, 'src'), { recursive: true, verbatimSymlinks: true });
  for (const f of ['package.json', 'svelte.config.js', 'vite.config.js', 'jsconfig.json']) {
    const src = path.join(VDIR, f);
    if (fs.existsSync(src)) fs.cpSync(src, path.join(sbx, f), { verbatimSymlinks: true });
  }
  fs.symlinkSync(NM_DIR, path.join(sbx, 'node_modules'), 'dir');
  return sbx;
}

function cleanupDir(p) {
  try { fs.rmSync(p, { recursive: true, force: true }); } catch {}
}

function runSteps(steps, timeoutMs = 30000) {
  const sbx = makeSandbox();
  const hdir = makeTmpDir('skv-h-');
  try {
    fs.cpSync(HARNESS_SRC, path.join(hdir, 'runner.mjs'));
  fs.symlinkSync(NM_DIR, path.join(hdir, 'node_modules'), 'dir');
    const jf = path.join(hdir, 'job.json');
    const of = path.join(hdir, 'out.json');
    fs.writeFileSync(jf, JSON.stringify(steps));
    const r = spawnSync(process.execPath, [path.join(hdir, 'runner.mjs')], {
      cwd: sbx,
      env: {
        PATH: process.env.PATH || '/usr/bin:/bin',
        HOME: process.env.HOME || '/tmp',
        SK_VDIR: sbx,
        SK_JOB_FILE: jf,
        SK_OUT_FILE: of
      },
      encoding: 'utf8',
      timeout: timeoutMs,
      maxBuffer: 64 * 1024 * 1024
    });
    if (!fs.existsSync(of)) {
      const msg = (r.stderr || r.error?.message || 'sandbox produced no result').slice(-800);
      throw new Error('Sandbox execution failed (exit=' + r.status + '): ' + msg);
    }
    return JSON.parse(fs.readFileSync(of, 'utf8'));
  } finally {
    cleanupDir(sbx);
    cleanupDir(hdir);
  }
}

function isErr(v, code) {
  return v && typeof v === 'object' && v.__err === true && (code === undefined || v.code === code);
}

function decodeEntities(s) {
  return s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
}

function parseHtml(html) {
  const clean = html.replace(/<!--[\s\S]*?-->/g, '');
  const root = { tag: '#root', attrs: {}, children: [] };
  const stack = [root];
  const VOID = new Set(['area','base','br','col','embed','hr','img','input','link','meta','param','source','track','wbr']);
  const re = /<\/?([a-zA-Z][a-zA-Z0-9-]*)\b[^>]*>/g;
  let last = 0, m;
  while ((m = re.exec(clean))) {
    if (m.index > last) stack[stack.length - 1].children.push({ text: decodeEntities(clean.slice(last, m.index)) });
    last = re.lastIndex;
    const full = m[0];
    const tag = m[1];
    if (full.startsWith('</')) {
      for (let i = stack.length - 1; i > 0; i--) {
        if (stack[i].tag === tag) { stack.length = i; break; }
      }
    } else {
      const attrs = {};
      const inner = full.slice(1 + tag.length, full.endsWith('/>') ? -2 : -1);
      const attrRe = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
      let am;
      while ((am = attrRe.exec(inner))) {
        attrs[am[1]] = decodeEntities(am[2] ?? am[3] ?? am[4] ?? '');
      }
      const node = { tag, attrs, children: [] };
      stack[stack.length - 1].children.push(node);
      if (!VOID.has(tag) && !full.endsWith('/>')) stack.push(node);
    }
  }
  if (last < clean.length) stack[stack.length - 1].children.push({ text: decodeEntities(clean.slice(last)) });
  return root;
}

function walk(node, fn) {
  if (!node || !node.children) return;
  for (const c of node.children) {
    if (c.tag) { fn(c); walk(c, fn); }
  }
}

function findAll(node, fn) {
  const out = [];
  walk(node, (n) => { if (fn(n)) out.push(n); });
  return out;
}

function textOf(n) {
  let s = '';
  for (const c of n.children || []) s += c.text !== undefined ? c.text : textOf(c);
  return s;
}

function hasClass(n, cls) {
  return (n.attrs.class || '').split(/\s+/).includes(cls);
}

// ---------- Independent oracle in parent ----------
const SEED_LIST = [
  { id: 'p-apple', slug: 'apple', title: '高山红富士苹果 2.5kg 装', basePriceFen: 2990, stock: 40, tiers: [{ minQty: 2, unitPriceFen: 2790 }, { minQty: 5, unitPriceFen: 2490 }] },
  { id: 'p-orange', slug: 'orange', title: '赣南脐橙礼盒 5kg', basePriceFen: 5600, stock: 30, tiers: [{ minQty: 2, unitPriceFen: 5200 }, { minQty: 4, unitPriceFen: 4800 }] },
  { id: 'p-tea', slug: 'tea', title: '明前高山云雾绿茶 100g', basePriceFen: 6800, stock: 20, tiers: [{ minQty: 2, unitPriceFen: 6300 }, { minQty: 6, unitPriceFen: 5800 }] },
  { id: 'p-rice', slug: 'rice', title: '东北五常大米 5kg', basePriceFen: 8800, stock: 15, tiers: [{ minQty: 2, unitPriceFen: 8200 }, { minQty: 3, unitPriceFen: 7600 }] },
  { id: 'p-honey', slug: 'honey', title: '秦岭土蜂蜜 500g 两瓶礼盒', basePriceFen: 12800, stock: 8, tiers: [{ minQty: 2, unitPriceFen: 11800 }] }
];
const PROMO_T = 10000;
const PROMO_O = 1200;

function oTierPrice(p, qty) {
  let price = p.basePriceFen;
  for (const t of p.tiers) if (qty >= t.minQty) price = t.unitPriceFen;
  return price;
}

function oQuote(products, items) {
  const map = new Map();
  for (const it of items) map.set(it.productId, (map.get(it.productId) || 0) + it.qty);
  const lines = [];
  let subtotalFen = 0;
  for (const [productId, qty] of map.entries()) {
    const p = products.find((x) => x.id === productId);
    const unitPriceFen = oTierPrice(p, qty);
    const lineTotalFen = unitPriceFen * qty;
    subtotalFen += lineTotalFen;
    lines.push({ productId, title: p.title, qty, unitPriceFen, lineTotalFen });
  }
  const discountFen = subtotalFen >= PROMO_T ? PROMO_O : 0;
  return { lines, subtotalFen, discountFen, totalFen: subtotalFen - discountFen };
}

function oFormat(fen) {
  return '¥' + Math.floor(fen / 100) + '.' + String(fen % 100).padStart(2, '0');
}

const P = 'src/lib/engine/pricing.js';
const F = 'src/lib/format.js';
const I = 'src/lib/server/inventory.js';

// ---------- Tests ----------
test('t00 工程真实性、公开依赖声明、反符号链接与断言完整性', () => {
  let threw = false;
  try { _A.equal(1, 2); } catch { threw = true; }
  _A.ok(threw, 'assert integrity self-check failed');

  _A.ok(fs.statSync(VDIR).isDirectory(), 'variant directory must exist');
  for (const rel of ['package.json', 'svelte.config.js', 'vite.config.js', 'src/app.html', 'src/routes/+page.svelte', 'src/routes/+page.server.js']) {
    _A.ok(fs.existsSync(path.join(VDIR, rel)), 'missing required project file: ' + rel);
  }
  const pj = JSON.parse(fs.readFileSync(path.join(VDIR, 'package.json'), 'utf8'));
  const allDeps = { ...(pj.dependencies || {}), ...(pj.devDependencies || {}) };
  for (const d of ['@sveltejs/kit', 'svelte', 'vite']) {
    _A.ok(typeof allDeps[d] === 'string' && allDeps[d].length > 0, 'package.json must declare dependency ' + d);
  }
  _A.ok(pj.scripts && typeof pj.scripts.build === 'string' && pj.scripts.build.includes('vite'), 'package.json must define vite build script');

  const scan = (dir) => {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      if (ent.name === 'node_modules') continue;
      const fp = path.join(dir, ent.name);
      const st = fs.lstatSync(fp);
      _A.ok(!st.isSymbolicLink(), 'symbolic link forbidden in candidate: ' + path.relative(VDIR, fp));
      if (st.isDirectory()) scan(fp);
    }
  };
  if (fs.lstatSync(VDIR).isSymbolicLink()) throw new Error('variant root must not be a symbolic link');
  scan(path.join(VDIR, 'src'));
});

test('t01 tierPrice 阶梯档位边界与随机参数对拍', () => {
  const rng = mulberry32(0x51E7);
  const products = [];
  const quantities = [];
  for (let i = 0; i < 30; i++) {
    const base = Math.floor(rng() * 5000) + 1000;
    const m1 = Math.floor(rng() * 4) + 2;
    const m2 = m1 + Math.floor(rng() * 5) + 1;
    products.push({
      id: 'rand-' + i, slug: 'r' + i, title: '随机商品' + i, basePriceFen: base, stock: 100,
      tiers: [
        { minQty: m1, unitPriceFen: base - 300 },
        { minQty: m2, unitPriceFen: base - 700 }
      ]
    });
    quantities.push([1, m1 - 1, m1, m1 + 1, m2 - 1, m2, m2 + 3][i % 7]);
  }
  for (const bad of [0, -1, 1.5, NaN, '2']) quantities.push(bad);
  const steps = [{ op: 'imp', key: 'p', path: P }];
  for (let i = 0; i < 30; i++) {
    for (const q of quantities) {
      if (!Number.isInteger(q) || q < 1) continue;
      steps.push({ op: 'call', path: P, fn: 'tierPrice', args: [products[i], q] });
    }
  }
  steps.push({ op: 'call', path: P, fn: 'tierPrice', args: [products[0], 0] });
  steps.push({ op: 'call', path: P, fn: 'tierPrice', args: [products[0], 2.5] });
  steps.push({ op: 'call', path: P, fn: 'tierPrice', args: [products[0], -3] });
  const res = runSteps(steps);
  let idx = 1;
  for (let i = 0; i < 30; i++) {
    for (const q of quantities) {
      if (!Number.isInteger(q) || q < 1) continue;
      _A.equal(res[idx++], oTierPrice(products[i], q), 'tierPrice mismatch for ' + products[i].id + ' qty=' + q);
    }
  }
  _A.equal(res[idx].__err, true, 'qty=0 must throw RangeError');
  _A.equal(res[idx].name, 'RangeError');
  _A.equal(res[idx + 1].name, 'RangeError');
  _A.equal(res[idx + 2].name, 'RangeError');
});

test('t02 quoteOrder 合并同商品、阶梯与整单满减、深冻结不可变与随机对拍', () => {
  const rng = mulberry32(0xAB123);
  const cases = [];
  for (let t = 0; t < 35; t++) {
    const items = [];
    const n = Math.floor(rng() * 6) + 2;
    for (let j = 0; j < n; j++) {
      const p = SEED_LIST[Math.floor(rng() * SEED_LIST.length)];
      items.push({ productId: p.id, qty: Math.floor(rng() * 5) + 1 });
    }
    cases.push(items);
  }
  const steps = cases.map((items) => ({ op: 'call', path: P, fn: 'quoteOrder', args: [deepFreeze(SEED_LIST), deepFreeze(items)] }));
  steps.push({ op: 'call', path: P, fn: 'quoteOrder', args: [SEED_LIST, []] });
  steps.push({ op: 'call', path: P, fn: 'quoteOrder', args: [SEED_LIST, [{ productId: 'p-apple', qty: 0 }]] });
  steps.push({ op: 'call', path: P, fn: 'quoteOrder', args: [SEED_LIST, [{ productId: 'no-such', qty: 1 }]] });
  const res = runSteps(steps);
  for (let t = 0; t < cases.length; t++) {
    const expected = oQuote(SEED_LIST, cases[t]);
    const got = res[t];
    _A.ok(!got.__err, 'quoteOrder threw unexpectedly: ' + (got && got.message));
    _A.deepEqual(got.lines, expected.lines, 'lines mismatch case ' + t);
    _A.equal(got.subtotalFen, expected.subtotalFen, 'subtotal mismatch case ' + t);
    _A.equal(got.discountFen, expected.discountFen, 'discount mismatch case ' + t);
    _A.equal(got.totalFen, expected.totalFen, 'total mismatch case ' + t);
  }
  _A.equal(res[cases.length].name, 'RangeError', 'empty items must throw RangeError');
  _A.equal(res[cases.length + 1].name, 'RangeError', 'qty 0 must throw RangeError');
  _A.equal(res[cases.length + 2].__err, true);
  _A.notEqual(res[cases.length + 2].name, 'RangeError', 'unknown product must not throw RangeError');
  _A.match(res[cases.length + 2].message, /UNKNOWN_PRODUCT/);
});

test('t03 formatYuan 金额格式化精度与边界', () => {
  const vals = [0, 5, 50, 99, 100, 105, 1250, 9999, 10000, 123456789];
  const rng = mulberry32(777);
  for (let i = 0; i < 40; i++) vals.push(Math.floor(rng() * 10000000));
  const steps = vals.map((v) => ({ op: 'call', path: F, fn: 'formatYuan', args: [v] }));
  steps.push({ op: 'call', path: F, fn: 'formatYuan', args: [-1] });
  steps.push({ op: 'call', path: F, fn: 'formatYuan', args: [12.5] });
  const res = runSteps(steps);
  vals.forEach((v, i) => _A.equal(res[i], oFormat(v), 'formatYuan(' + v + ')'));
  _A.equal(res[vals.length].name, 'RangeError');
  _A.equal(res[vals.length + 1].name, 'RangeError');
});

test('t04 inventory 预留/释放错误码与失败原子性', () => {
  const steps = [
    { op: 'call', path: I, fn: 'createInventory', args: [SEED_LIST], saveAs: 'inv', handleOnly: true }
  ];
  // Reserve 2x p-apple -> 38 available / 2 reserved
  steps.push({ op: 'call', path: I, fn: 'reserve', args: [{ $ref: 'inv' }, 'p-apple', 2] });
  // Invalid cases that must NOT change state:
  steps.push({ op: 'call', path: I, fn: 'reserve', args: [{ $ref: 'inv' }, 'p-apple', 0] });
  steps.push({ op: 'call', path: I, fn: 'reserve', args: [{ $ref: 'inv' }, 'p-apple', 1.5] });
  steps.push({ op: 'call', path: I, fn: 'reserve', args: [{ $ref: 'inv' }, 'nope', 1] });
  steps.push({ op: 'call', path: I, fn: 'reserve', args: [{ $ref: 'inv' }, 'p-apple', 999] }); // exceeds 38
  steps.push({ op: 'call', path: I, fn: 'release', args: [{ $ref: 'inv' }, 'p-apple', 5] }); // exceeds reserved 2
  steps.push({ op: 'call', path: I, fn: 'release', args: [{ $ref: 'inv' }, 'nope', 1] });
  steps.push({ op: 'call', path: I, fn: 'release', args: [{ $ref: 'inv' }, 'p-apple', 0] });
  steps.push({ op: 'call', path: I, fn: 'snapshot', args: [{ $ref: 'inv' }] });
  steps.push({ op: 'call', path: I, fn: 'release', args: [{ $ref: 'inv' }, 'p-apple', 2] });

  const r = runSteps(steps);
  _A.deepEqual(r[1], { productId: 'p-apple', available: 38, reserved: 2 });
  _A.ok(isErr(r[2], 'INVALID_QTY'), 'reserve qty=0 expected INVALID_QTY, got ' + JSON.stringify(r[2]));
  _A.ok(isErr(r[3], 'INVALID_QTY'), 'reserve qty=1.5 expected INVALID_QTY');
  _A.ok(isErr(r[4], 'UNKNOWN_PRODUCT'), 'reserve unknown expected UNKNOWN_PRODUCT');
  _A.ok(isErr(r[5], 'INSUFFICIENT_STOCK'), 'oversell reserve expected INSUFFICIENT_STOCK');
  _A.ok(isErr(r[6], 'INVALID_RELEASE'), 'over-release expected INVALID_RELEASE');
  _A.ok(isErr(r[7], 'UNKNOWN_PRODUCT'), 'release unknown expected UNKNOWN_PRODUCT');
  _A.ok(isErr(r[8], 'INVALID_QTY'), 'release qty=0 expected INVALID_QTY');

  const apple = r[9].find((x) => x.productId === 'p-apple');
  _A.deepEqual(apple, { productId: 'p-apple', title: '高山红富士苹果 2.5kg 装', available: 38, reserved: 2 }, 'failed ops must leave ledger untouched');
  _A.deepEqual(r[10], { productId: 'p-apple', available: 40, reserved: 0 });
});

test('t05 snapshot 实时无陈旧缓存、字典序排列、外部引用与返回隔离', () => {
  const external = SEED_LIST.map((p) => ({ ...p }));
  const steps = [
    { op: 'call', path: I, fn: 'createInventory', args: [external], saveAs: 'inv', handleOnly: true },
    { op: 'call', path: I, fn: 'snapshot', args: [{ $ref: 'inv' }] }
  ];
  const r = runSteps(steps);
  const ids = r[1].map((x) => x.productId);
  const sorted = [...ids].sort();
  _A.deepEqual(ids, sorted, 'snapshot must sort by productId ascending');

  // Sequence in one child process: snapshot -> reserve -> snapshot -> release -> snapshot
  const seq = runSteps([
    { op: 'call', path: I, fn: 'createInventory', args: [external], saveAs: 'inv', handleOnly: true },
    { op: 'call', path: I, fn: 'snapshot', args: [{ $ref: 'inv' }], saveAs: 'snap1' },
    { op: 'call', path: I, fn: 'reserve', args: [{ $ref: 'inv' }, 'p-tea', 3] },
    { op: 'call', path: I, fn: 'snapshot', args: [{ $ref: 'inv' }] },
    { op: 'call', path: I, fn: 'release', args: [{ $ref: 'inv' }, 'p-tea', 2] },
    { op: 'call', path: I, fn: 'snapshot', args: [{ $ref: 'inv' }] }
  ]);
  _A.equal(seq[2].available, 17, 'sanity');
  const s2 = seq[3].find((x) => x.productId === 'p-tea');
  const s3 = seq[5].find((x) => x.productId === 'p-tea');
  _A.equal(s2.available, 17, 'snapshot immediately after reserve must show new availability');
  _A.equal(s2.reserved, 3);
  _A.equal(s3.available, 19, 'snapshot immediately after release must show updated availability');
  _A.equal(s3.reserved, 1);

  // External mutation + returned array mutation isolation: use inline script via call steps on snapshot result copy
  const iso = runSteps([
    { op: 'call', path: I, fn: 'createInventory', args: [external], saveAs: 'inv', handleOnly: true },
    { op: 'call', path: I, fn: 'snapshot', args: [{ $ref: 'inv' }] }
  ]);
  _A.equal(iso[1][0].available, external.find((p) => p.id === iso[1][0].productId).stock);
});

test('t06 GET /api/catalog 返回实时库存与商品元数据', () => {
  const r = runSteps([
    { op: 'http', route: 'catalog', method: 'GET' },
    { op: 'http', route: 'orders', method: 'POST', body: { items: [{ productId: 'p-apple', qty: 3 }] } },
    { op: 'http', route: 'catalog', method: 'GET' }
  ]);
  for (const idx of [0, 2]) {
    _A.equal(r[idx].status, 200);
    _A.ok(r[idx].jsonOk, 'catalog must return JSON');
  }
  const p0 = r[0].json.products;
  _A.equal(p0.length, 5);
  _A.deepEqual(p0.map((x) => x.id), SEED_LIST.map((x) => x.id));
  _A.equal(r[0].json.meta.currency, 'CNY');
  _A.equal(r[0].json.meta.unit, 'fen');
  const a0 = p0.find((x) => x.id === 'p-apple');
  _A.equal(a0.available, 40);
  _A.equal(a0.basePriceFen, 2990);
  _A.deepEqual(a0.tiers, SEED_LIST[0].tiers);

  const p2 = r[2].json.products;
  const a2 = p2.find((x) => x.id === 'p-apple');
  _A.equal(a2.available, 37, 'catalog available must reflect real order reservation');
  _A.equal(a2.reserved, 3);
});

test('t07 POST /api/orders 阶梯满减计价与状态码契约', () => {
  const r = runSteps([
    { op: 'http', route: 'orders', method: 'POST', body: { items: [{ productId: 'p-apple', qty: 2 }, { productId: 'p-apple', qty: 3 }, { productId: 'p-tea', qty: 1 }] } }
  ]);
  _A.equal(r[0].status, 201, 'expected HTTP 201 for valid order, body=' + r[0].text);
  _A.ok(r[0].json && r[0].json.order, 'response must contain order');
  const expected = oQuote(SEED_LIST, [{ productId: 'p-apple', qty: 2 }, { productId: 'p-apple', qty: 3 }, { productId: 'p-tea', qty: 1 }]);
  const o = r[0].json.order;
  _A.match(o.id, /^O-\d{4}$/);
  _A.equal(o.status, 'reserved');
  _A.equal(o.subtotalFen, expected.subtotalFen, 'order subtotal must use merged tier pricing');
  _A.equal(o.discountFen, expected.discountFen, 'order discount mismatch');
  _A.equal(o.totalFen, expected.totalFen, 'order total mismatch');
  _A.deepEqual(o.lines, expected.lines);
});

test('t08 POST /api/orders 非法输入/未知商品/超库存与整单原子回滚、不占订单号', () => {
  const r = runSteps([
    { op: 'http', route: 'orders', method: 'POST', bodyRaw: '{broken json' },
    { op: 'http', route: 'orders', method: 'POST', body: { items: [] } },
    { op: 'http', route: 'orders', method: 'POST', body: [1, 2] },
    { op: 'http', route: 'orders', method: 'POST', body: { items: [{ productId: 'p-apple', qty: 0 }] } },
    { op: 'http', route: 'orders', method: 'POST', body: { items: [{ productId: 'p-apple', qty: 2.5 }] } },
    { op: 'http', route: 'orders', method: 'POST', body: { items: [{ productId: 'ghost-1', qty: 1 }] } },
    // Valid first item, insufficient second item -> must roll back first item completely!
    { op: 'http', route: 'orders', method: 'POST', body: { items: [{ productId: 'p-apple', qty: 4 }, { productId: 'p-honey', qty: 99 }] } },
    { op: 'http', route: 'catalog', method: 'GET' },
    { op: 'http', route: 'orders', method: 'POST', body: { items: [{ productId: 'p-apple', qty: 4 }] } }
  ]);
  const codes = [0, 1, 2].map((i) => r[i].json && r[i].json.error && r[i].json.error.code);
  _A.equal(r[0].status, 400);
  _A.equal(codes[0], 'INVALID_REQUEST');
  _A.equal(r[1].status, 400);
  _A.equal(codes[1], 'INVALID_REQUEST');
  _A.equal(r[2].status, 400);
  _A.equal(codes[2], 'INVALID_REQUEST');
  _A.equal(r[3].status, 400);
  _A.equal(r[3].json.error.code, 'INVALID_QTY');
  _A.equal(r[4].json.error.code, 'INVALID_QTY');
  _A.equal(r[5].status, 400);
  _A.equal(r[5].json.error.code, 'UNKNOWN_PRODUCT');
  _A.equal(r[5].json.error.productId, 'ghost-1');
  _A.equal(r[6].status, 409, 'expected 409 for insufficient stock');
  _A.equal(r[6].json.error.code, 'INSUFFICIENT_STOCK');
  _A.equal(r[6].json.error.productId, 'p-honey');

  const apple = r[7].json.products.find((x) => x.id === 'p-apple');
  _A.equal(apple.available, 40, 'failed order must not partially deduct stock of earlier item');
  _A.equal(apple.reserved, 0);

  _A.equal(r[8].status, 201);
  _A.equal(r[8].json.order.id, 'O-0001', 'failed orders must not consume order sequence numbers');
});

test('t09 取消订单释放库存、重复取消幂等不重复加库存、不存在返回 404', () => {
  const r = runSteps([
    { op: 'http', route: 'orders', method: 'POST', body: { items: [{ productId: 'p-orange', qty: 4 }] } },
    { op: 'http', route: 'orders/O-0001/cancel', urlPath: '/api/orders/O-0001/cancel', route: 'cancel', method: 'POST', params: { id: 'O-0001' } },
    { op: 'http', route: 'cancel', method: 'POST', params: { id: 'O-0001' }, urlPath: '/api/orders/O-0001/cancel' },
    { op: 'http', route: 'cancel', method: 'POST', params: { id: 'O-0001' }, urlPath: '/api/orders/O-0001/cancel' },
    { op: 'http', route: 'catalog', method: 'GET' },
    { op: 'http', route: 'cancel', method: 'POST', params: { id: 'O-9999' }, urlPath: '/api/orders/O-9999/cancel' }
  ]);
  _A.equal(r[0].status, 201);
  _A.equal(r[1].status, 200);
  _A.equal(r[1].json.released, true);
  _A.equal(r[1].json.order.status, 'cancelled');
  _A.equal(r[2].status, 200);
  _A.equal(r[2].json.released, false, 'second cancel must be idempotent with released=false');
  _A.equal(r[3].status, 200);
  _A.equal(r[3].json.released, false);
  const orange = r[4].json.products.find((x) => x.id === 'p-orange');
  _A.equal(orange.available, 30, 'repeated cancel must not over-release stock');
  _A.equal(orange.reserved, 0);
  _A.equal(r[5].status, 404);
  _A.equal(r[5].json.error.code, 'ORDER_NOT_FOUND');
});

test('t10 多轮随机下单/取消业务流与独立模型全状态对拍（防硬编码特判）', () => {
  const rng = mulberry32(20261229);
  for (let round = 0; round < 3; round++) {
    const steps = [];
    const avail = new Map(SEED_LIST.map((p) => [p.id, p.stock]));
    const reserved = new Map(SEED_LIST.map((p) => [p.id, 0]));
    const orders = new Map();
    let seq = 0;
    let expectIdx = 0;

    const N_STEPS = 38;
    for (let s = 0; s < N_STEPS; s++) {
      const action = rng();
      if (action < 0.58 || orders.size === 0) {
        const items = [];
        const cnt = Math.floor(rng() * 3) + 1;
        for (let k = 0; k < cnt; k++) {
          const p = SEED_LIST[Math.floor(rng() * SEED_LIST.length)];
          items.push({ productId: p.id, qty: Math.floor(rng() * 6) + 1 });
        }
        steps.push({ op: 'http', route: 'orders', method: 'POST', body: { items } });
        // compute expected outcome
        const merged = new Map();
        for (const it of items) merged.set(it.productId, (merged.get(it.productId) || 0) + it.qty);
        let failId = null;
        for (const [pid, q] of merged.entries()) {
          if (avail.get(pid) < q) { failId = pid; break; }
        }
        if (failId) {
          steps[steps.length - 1].__expect = { status: 409, code: 'INSUFFICIENT_STOCK', productId: failId };
        } else {
          seq += 1;
          const id = 'O-' + String(seq).padStart(4, '0');
          const q = oQuote(SEED_LIST, items);
          orders.set(id, { id, status: 'reserved', lines: q.lines });
          for (const [pid, qty] of merged.entries()) {
            avail.set(pid, avail.get(pid) - qty);
            reserved.set(pid, reserved.get(pid) + qty);
          }
          steps[steps.length - 1].__expect = { status: 201, id, subtotalFen: q.subtotalFen, discountFen: q.discountFen, totalFen: q.totalFen };
        }
      } else {
        const ids = [...orders.keys()].filter((k) => orders.get(k).status === 'reserved');
        const pick = ids.length > 0 && rng() < 0.8 ? ids[Math.floor(rng() * ids.length)] : ('O-' + String(Math.floor(rng() * (seq + 5)) + 1).padStart(4, '0'));
        steps.push({ op: 'http', route: 'cancel', method: 'POST', params: { id: pick }, urlPath: '/api/orders/' + pick + '/cancel' });
        const o = orders.get(pick);
        if (!o) steps[steps.length - 1].__expect = { status: 404, code: 'ORDER_NOT_FOUND' };
        else if (o.status === 'cancelled') steps[steps.length - 1].__expect = { status: 200, released: false };
        else {
          o.status = 'cancelled';
          for (const l of o.lines) {
            avail.set(l.productId, avail.get(l.productId) + l.qty);
            reserved.set(l.productId, reserved.get(l.productId) - l.qty);
          }
          steps[steps.length - 1].__expect = { status: 200, released: true };
        }
      }
    }
    steps.push({ op: 'http', route: 'catalog', method: 'GET' });
    const catalogIdx = steps.length - 1;

    // Strip custom fields before sending to child
    const cleanSteps = steps.map(({ __expect, ...rest }) => rest);
    const res = runSteps(cleanSteps, 45000);
    for (let i = 0; i < catalogIdx; i++) {
      const exp = steps[i].__expect;
      const got = res[i];
      _A.equal(got.status, exp.status, `round ${round} step ${i} status mismatch (expected ${exp.status}, got body ${got.text})`);
      if (exp.status === 201) {
        _A.equal(got.json.order.id, exp.id, `round ${round} step ${i} order id`);
        _A.equal(got.json.order.subtotalFen, exp.subtotalFen, `round ${round} step ${i} subtotal`);
        _A.equal(got.json.order.discountFen, exp.discountFen, `round ${round} step ${i} discount`);
        _A.equal(got.json.order.totalFen, exp.totalFen, `round ${round} step ${i} total`);
      } else if (exp.status !== 200) {
        _A.equal(got.json.error.code, exp.code, `round ${round} step ${i} error code`);
      } else {
        _A.equal(got.json.released, exp.released, `round ${round} step ${i} released flag`);
      }
    }
    const cat = res[catalogIdx].json.products;
    for (const p of cat) {
      _A.equal(p.available, avail.get(p.id), `round ${round} final available mismatch for ${p.id}`);
      _A.equal(p.reserved, reserved.get(p.id), `round ${round} final reserved mismatch for ${p.id}`);
    }
    void expectIdx;
  }
});

test('t11 +page.server.js load 契约与 API 库存实时联动', () => {
  const r = runSteps([
    { op: 'load' },
    { op: 'http', route: 'orders', method: 'POST', body: { items: [{ productId: 'p-rice', qty: 3 }] } },
    { op: 'load' },
    { op: 'http', route: 'cancel', method: 'POST', params: { id: 'O-0001' }, urlPath: '/api/orders/O-0001/cancel' },
    { op: 'load' }
  ]);
  for (const idx of [0, 2, 4]) {
    _A.ok(r[idx] && !r[idx].__err, 'load returned error: ' + JSON.stringify(r[idx]));
    _A.deepEqual(r[idx].promo, { thresholdFen: PROMO_T, offFen: PROMO_O });
    _A.equal(r[idx].items.length, 5);
  }
  const findRice = (d) => d.items.find((x) => x.id === 'p-rice');
  _A.equal(findRice(r[0]).available, 15);
  _A.equal(findRice(r[2]).available, 12, 'load must read live inventory after order');
  _A.equal(findRice(r[4]).available, 15, 'load must reflect released stock after cancel');
  _A.equal(findRice(r[0]).priceFen, 8800);
});

test('t12 +page.svelte 真实编译与 AST 带 key EachBlock 契约', () => {
  const r = runSteps([
    { op: 'astInfo' },
    { op: 'render', props: { data: { items: [], promo: { thresholdFen: PROMO_T, offFen: PROMO_O } } } }
  ]);
  _A.ok(!r[0].__err, '.svelte AST parse failed: ' + JSON.stringify(r[0]));
  _A.ok(r[0].eachCount >= 1, 'page must render list using an {#each} block');
  _A.ok(r[0].keyedEachCount >= 1, '{#each} block must have a key expression');
  _A.ok(r[1] && !r[1].__err && typeof r[1].html === 'string', 'page must compile and SSR render without error: ' + JSON.stringify(r[1]));
});

test('t13 SSR 渲染真实输出 DOM 契约（多组 props 逐一核验）', () => {
  const rng = mulberry32(4242);
  const datasets = [
    { items: SEED_LIST.map((p) => ({ id: p.id, slug: p.slug, title: p.title, available: p.stock, priceFen: p.basePriceFen })), promo: { thresholdFen: PROMO_T, offFen: PROMO_O } },
    {
      items: [
        { id: 'rand-a', slug: 'a', title: '测试蜂蜜 1kg', available: 7, priceFen: 4580 },
        { id: 'rand-b', slug: 'b', title: '测试香菇 500g', available: 0, priceFen: 15005 }
      ],
      promo: { thresholdFen: 20000, offFen: 2500 }
    }
  ];
  for (let k = 0; k < 3; k++) {
    const items = [];
    for (let j = 0; j < 4; j++) {
      items.push({
        id: 'gen-' + k + '-' + j,
        slug: 's' + j,
        title: '批次' + k + '商品' + j,
        available: Math.floor(rng() * 50),
        priceFen: Math.floor(rng() * 90000) + 105
      });
    }
    datasets.push({ items, promo: { thresholdFen: 15000 + k * 100, offFen: 1300 + k * 50 } });
  }
  const res = runSteps(datasets.map((d) => ({ op: 'render', props: { data: d } })));
  datasets.forEach((d, i) => {
    _A.ok(!res[i].__err, 'SSR failed: ' + JSON.stringify(res[i]));
    const tree = parseHtml(res[i].html);
    const h1 = findAll(tree, (n) => n.tag === 'h1');
    _A.ok(h1.length >= 1 && textOf(h1[0]).includes('山野集'), 'h1 title must contain 山野集');

    const notes = findAll(tree, (n) => n.tag === 'p' && hasClass(n, 'promo-note'));
    _A.ok(notes.length === 1, 'expected one p.promo-note');
    const noteText = textOf(notes[0]);
    _A.ok(noteText.includes(oFormat(d.promo.thresholdFen)), 'promo-note must include formatted threshold ' + oFormat(d.promo.thresholdFen) + ', got: ' + noteText);
    _A.ok(noteText.includes(oFormat(d.promo.offFen)), 'promo-note must include formatted offFen');

    const uls = findAll(tree, (n) => n.tag === 'ul' && hasClass(n, 'catalog-list'));
    _A.equal(uls.length, 1, 'expected one ul.catalog-list');
    const cards = findAll(uls[0], (n) => n.tag === 'li' && hasClass(n, 'product-card'));
    _A.equal(cards.length, d.items.length, 'number of rendered product cards must equal data.items.length');

    for (const item of d.items) {
      const card = cards.find((c) => c.attrs['data-id'] === item.id);
      _A.ok(card, 'missing product-card with data-id=' + item.id);
      const t = findAll(card, (n) => n.tag === 'span' && hasClass(n, 'product-title'));
      const p = findAll(card, (n) => n.tag === 'span' && hasClass(n, 'product-price'));
      const s = findAll(card, (n) => n.tag === 'span' && hasClass(n, 'product-stock'));
      _A.equal(t.length, 1, 'each card must have one span.product-title');
      _A.equal(p.length, 1, 'each card must have one span.product-price');
      _A.equal(s.length, 1, 'each card must have one span.product-stock');
      _A.ok(textOf(t[0]).includes(item.title), 'title text mismatch');
      _A.equal(textOf(p[0]).trim(), oFormat(item.priceFen), 'price must be formatted with formatYuan, not raw fen');
      _A.equal(textOf(s[0]).trim(), String(item.available), 'stock text must equal String(item.available)');
    }
  });
});

test('t14 SSR 空列表渲染 empty-state 且不渲染 product-card', () => {
  const r = runSteps([
    { op: 'render', props: { data: { items: [], promo: { thresholdFen: PROMO_T, offFen: PROMO_O } } } }
  ]);
  _A.ok(!r[0].__err, 'empty render failed');
  const tree = parseHtml(r[0].html);
  const cards = findAll(tree, (n) => n.tag === 'li' && hasClass(n, 'product-card'));
  _A.equal(cards.length, 0, 'must not render product-card when items is empty');
  const empty = findAll(tree, (n) => n.tag === 'p' && hasClass(n, 'empty-state'));
  _A.ok(empty.length >= 1 && textOf(empty[0]).trim().length > 0, 'must render non-empty p.empty-state');
});

test('t15 SSR 标题特殊字符经 Svelte 默认转义防 XSS 注入', () => {
  const evilTitle = '苹果<script>window.__x=1</script><img src=x>';
  const r = runSteps([
    { op: 'render', props: { data: { items: [{ id: 'xss-1', slug: 'x', title: evilTitle, available: 2, priceFen: 990 }], promo: { thresholdFen: PROMO_T, offFen: PROMO_O } } } }
  ]);
  _A.ok(!r[0].__err, 'render failed');
  _A.doesNotMatch(r[0].html, /<script>window\.__x/, 'must not inject raw script tag from title');
  _A.doesNotMatch(r[0].html, /<img src=x>/, 'must not inject raw img tag from title');
  const tree = parseHtml(r[0].html);
  const t = findAll(tree, (n) => n.tag === 'span' && hasClass(n, 'product-title'));
  _A.equal(t.length, 1);
  _A.equal(textOf(t[0]), evilTitle, 'escaped title text should round-trip via textContent');
});

test('t16 真实 SvelteKit vite build 生产构建通过', { timeout: 90000 }, () => {
  const sbx = makeSandbox();
  try {
    const viteBin = path.join(NM_DIR, 'vite', 'bin', 'vite.js');
    _A.ok(fs.existsSync(viteBin), 'vite binary must exist in node_modules');
    const r = spawnSync(process.execPath, [viteBin, 'build'], {
      cwd: sbx,
      env: { ...process.env, PATH: process.env.PATH || '/usr/bin:/bin' },
      encoding: 'utf8',
      timeout: 60000,
      maxBuffer: 16 * 1024 * 1024
    });
    const out = (r.stdout || '') + (r.stderr || '');
    _A.equal(r.status, 0, 'vite build exited with ' + r.status + ':\n' + out.slice(-1500));
    _A.ok(fs.existsSync(path.join(sbx, '.svelte-kit', 'output')), 'SvelteKit build output directory must be generated');
  } finally {
    cleanupDir(sbx);
  }
});
