// 通用隔离沙箱子进程执行器（不含任何测试期望值或 oracle）
// 通过环境变量接收 SK_VDIR / SK_JOB_FILE / SK_OUT_FILE，输出纯 JSON 执行结果
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { registerHooks } from 'node:module';
import { compile } from 'svelte/compiler';

const VDIR = path.resolve(process.env.SK_VDIR);
const JOB_FILE = process.env.SK_JOB_FILE;
const OUT_FILE = process.env.SK_OUT_FILE;
const TAG = 'sb' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

registerHooks({
  resolve(specifier, ctx, next) {
    if (specifier.startsWith('$lib/')) {
      return next(pathToFileURL(path.join(VDIR, 'src/lib', specifier.slice(5))).href, ctx);
    }
    return next(specifier, ctx);
  },
  load(url, ctx, next) {
    if (url.startsWith('file:') && url.split('?')[0].endsWith('.svelte')) {
      const filePath = fileURLToPath(url.split('?')[0]);
      const code = compile(fs.readFileSync(filePath, 'utf8'), {
        generate: 'server',
        filename: filePath
      }).js.code;
      return { format: 'module', source: code, shortCircuit: true };
    }
    return next(url, ctx);
  }
});

function deepResolve(v, vars) {
  if (v && typeof v === 'object') {
    if ('$ref' in v) return vars[v.$ref];
    if (Array.isArray(v)) return v.map((x) => deepResolve(x, vars));
    const out = {};
    for (const [k, val] of Object.entries(v)) out[k] = deepResolve(val, vars);
    return out;
  }
  return v;
}

function errObj(e) {
  return {
    __err: true,
    name: e && e.name ? String(e.name) : 'Error',
    code: e && e.code !== undefined ? String(e.code) : null,
    message: e && e.message !== undefined ? String(e.message) : String(e)
  };
}

const modCache = {};
async function loadMod(relPath) {
  const key = relPath;
  if (!modCache[key]) {
    const url = pathToFileURL(path.join(VDIR, relPath)).href + '?sk=' + TAG;
    modCache[key] = await import(url);
  }
  return modCache[key];
}

const ROUTES = {
  catalog: 'src/routes/api/catalog/+server.js',
  orders: 'src/routes/api/orders/+server.js',
  cancel: 'src/routes/api/orders/[id]/cancel/+server.js'
};

function walkAst(node, stats) {
  if (!node || typeof node !== 'object') return;
  if (node.type === 'EachBlock') {
    stats.eachCount += 1;
    if (node.key) stats.keyedEachCount += 1;
  }
  for (const v of Object.values(node)) {
    if (Array.isArray(v)) {
      for (const x of v) walkAst(x, stats);
    } else if (v && typeof v === 'object' && typeof v.type === 'string') {
      walkAst(v, stats);
    }
  }
}

const results = [];
const vars = {};
const steps = JSON.parse(fs.readFileSync(JOB_FILE, 'utf8'));
// Remove input job file and environment pointers BEFORE loading candidate code
try { fs.rmSync(JOB_FILE, { force: true }); } catch {}
delete process.env.SK_JOB_FILE;
delete process.env.SK_OUT_FILE;
delete process.env.SK_VDIR;

for (const step of steps) {
  try {
    if (step.op === 'imp') {
      const mod = await loadMod(step.path);
      if (step.varsFromExports) {
        for (const k of Object.keys(mod)) vars[k] = mod[k];
      }
      results.push({ ok: true, exports: Object.keys(mod).sort() });
    } else if (step.op === 'call') {
      const mod = await loadMod(step.path);
      const args = deepResolve(step.args || [], vars);
      const val = await mod[step.fn](...args);
      if (step.saveAs) vars[step.saveAs] = val;
      if (val !== undefined && typeof val !== 'function' && (typeof val !== 'object' || val === null || JSON.stringify(val) !== undefined)) {
        if (val !== null && typeof val === 'object' && step.handleOnly) {
          results.push({ ok: true, saved: true });
        } else {
          results.push(val);
        }
      } else {
        results.push({ ok: true, saved: Boolean(step.saveAs) });
      }
    } else if (step.op === 'http') {
      const mod = await loadMod(ROUTES[step.route]);
      const fn = mod[step.method];
      if (typeof fn !== 'function') {
        results.push({ __err: true, name: 'RouteExportError', code: null, message: 'missing route export ' + step.method });
        continue;
      }
      const url = new URL('http://localhost' + (step.urlPath || '/api/' + step.route));
      const init = { method: step.method, headers: { 'content-type': 'application/json' } };
      if (step.bodyRaw !== undefined) {
        init.body = step.bodyRaw;
      } else if (step.body !== undefined) {
        init.body = JSON.stringify(step.body);
      }
      const request = new Request(url.href, init);
      const resp = await fn({ request, params: step.params || {}, url, locals: {} });
      const text = await resp.text();
      let parsed = undefined;
      let jsonOk = false;
      try {
        parsed = JSON.parse(text);
        jsonOk = true;
      } catch {}
      const rec = { status: resp.status, contentType: resp.headers.get('content-type') || '', jsonOk, text: text.slice(0, 3000) };
      if (jsonOk) rec.json = parsed;
      results.push(rec);
    } else if (step.op === 'load') {
      const mod = await loadMod('src/routes/+page.server.js');
      const val = await mod.load({ url: new URL('http://localhost/'), params: {}, locals: {} });
      results.push(val === undefined ? null : JSON.parse(JSON.stringify(val)));
    } else if (step.op === 'render') {
      const p = path.join(VDIR, 'src/routes/+page.svelte');
      const compMod = await import(pathToFileURL(p).href + '?sk=' + TAG + '_' + results.length);
      const { render } = await import('svelte/server');
      const r = render(compMod.default, { props: deepResolve(step.props, vars) });
      results.push({ html: r.body, head: r.head || '' });
    } else if (step.op === 'astInfo') {
      const { parse } = await import('svelte/compiler');
      const src = fs.readFileSync(path.join(VDIR, 'src/routes/+page.svelte'), 'utf8');
      const stats = { eachCount: 0, keyedEachCount: 0 };
      walkAst(parse(src, { modern: true }), stats);
      results.push(stats);
    } else {
      results.push({ __err: true, name: 'UnknownOp', message: 'unknown op' });
    }
  } catch (e) {
    results.push(errObj(e));
  }
}

fs.writeFileSync(OUT_FILE, JSON.stringify(results));
