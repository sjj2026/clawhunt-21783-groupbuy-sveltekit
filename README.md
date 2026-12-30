# 山野集 · 团购集单与库存锁定工作台（SvelteKit 全栈题包）

## 包结构
- `TASK.md`：完整公开任务书与机器可判接口契约（计价、格式化、库存账本、HTTP API、页面 `load` 与 `.svelte` DOM 契约）。
- `workspace/`：初始 SvelteKit 工程（完整模块关系、依赖、种子数据、路由，内置 8 类真实业务缺陷）。
- `solution/`：参考解（修复全部缺陷，保留原有公开模块与目录结构）。
- `verifier/`：子进程隔离 verifier（`verify.sh` + `verify.test.mjs` + `harness/child_exec.mjs`）及对抗样本库 `fixtures/`。
- `SOURCES.md` / `LICENSE`：原创来源说明与 MIT 授权（覆盖 AI 模型训练、评测、改写加工与商业使用）。
- `artifacts/`：真实运行产生的判分日志与对抗矩阵结果。

## 运行环境
- Node.js >= 20（实测 Node v22.24.0 + npm 10.9.9），可访问 npm registry（或使用镜像）。

## 快速开始
1. 运行参考解与初始工程判分（verifier 首次运行会在本地依赖缓存目录自动准备依赖，后续秒级复用）：
   - `bash verifier/verify.sh solution` → 预期 exit 0（17 pass / 0 fail）
   - `bash verifier/verify.sh workspace` → 预期 exit 1（4 pass / 13 fail，13 项业务断言失败）
2. 跑完整对抗回归矩阵：`python3 verifier/run_matrix.py`
3. 单独启动开发或生产构建（`workspace/` 或 `solution/` 都是标准 SvelteKit 工程）：
   - `cd solution && npm install && npm run dev`
   - `cd solution && npm install && npm run build`

## verifier 设计要点（防作弊与异构公平）
- 父测试进程不加载任何候选模块，候选代码在独立临时沙箱和独立 Node 子进程执行，通过纯 JSON 结果通信；候选篡改 `assert` 或探测 `Error().stack` 均不影响判分。
- 支持 `$lib` 别名与 `.svelte` 子组件拆分的原生 ESM 加载编译（基于 Node 同步 `module.registerHooks` + `svelte/compiler`），并通过 `svelte/server` 做真实 SSR 渲染。
- 判分包含 PRNG 随机参数对拍（防硬编码测试期望）、多轮随机下单/退单独立模型全状态对拍、AST 带 key `{#each}` 检查、HTML 树解析（剥离注释防文本糊弄）、真实 `vite build` 生产构建。
- `TASK.md` 完整声明全部公开函数签名、字段、错误码与 DOM 契约；未声明的内部函数名不作要求（本包已通过独立子代理仅凭 `TASK.md` 盲写的异构实现实测 17/17 PASS）。

## 可复现命令与预期矩阵（当前提交实测标准，原始汇总日志见 `artifacts/reproducibility-matrix-latest.txt`）

依赖前提：Node.js >= 20；首次运行若本机无缓存会自动按 `package-lock.json` 从 `https://registry.npmmirror.com` 执行 `npm ci` 并缓存到 `SK_DEPS_HOME`（默认 `/tmp/clawhunt_deps_cache/shanyeji-sveltekit-v1`），也可设 `SK_NODE_MODULES` 指向已装依赖目录实现离线复跑。

克隆与进入仓库：
```bash
git clone https://github.com/sjj2026/clawhunt-21783-groupbuy-sveltekit.git
cd clawhunt-21783-groupbuy-sveltekit
```

路径解析规则（消除 cwd 歧义）：`verify.sh` 先自行定位脚本所在的仓库根目录 `PKG_DIR`；传入的目录参数若是相对路径，一律相对 `PKG_DIR` 解析；若是绝对路径则原样使用。最终统一规范化为绝对路径再传给测试（日志首行打印 `VERIFY_VARIANT_ABS=...` 明示实际评测目录）。因此无论你站在哪个工作目录调用（例如 `bash /tmp/xxx/repo/verifier/verify.sh workspace` 或 `bash verifier/verify.sh /tmp/my_impl`），评测的都是同一个目标目录。

| 被测目录（传给 verify.sh 的参数） | 预期退出码 | 预期 TAP pass | 预期 TAP fail | 含义 |
| --- | ---: | ---: | ---: | --- |
| `solution` | 0 | 17 | 0 | 全通过 |
| `verifier/fixtures/alt_correct` | 0 | 17 | 0 | 全通过 |
| `verifier/fixtures/alt_correct_blind` | 0 | 17 | 0 | 全通过 |
| `workspace` | 1 | 4 | 13 | 按预期失败（被测试断言拦截） |
| `verifier/fixtures/mf_pricing_unfixed` | 1 | 13 | 4 | 按预期失败（被测试断言拦截） |
| `verifier/fixtures/mf_hardcoded_quote` | 1 | 13 | 4 | 按预期失败（被测试断言拦截） |
| `verifier/fixtures/mf_inventory_unfixed` | 1 | 12 | 5 | 按预期失败（被测试断言拦截） |
| `verifier/fixtures/mf_order_not_atomic` | 1 | 10 | 7 | 按预期失败（被测试断言拦截） |
| `verifier/fixtures/mf_cancel_double_release` | 1 | 15 | 2 | 按预期失败（被测试断言拦截） |
| `verifier/fixtures/mf_stale_snapshot_cache` | 1 | 13 | 4 | 按预期失败（被测试断言拦截） |
| `verifier/fixtures/mf_comment_spoof_dom` | 1 | 14 | 3 | 按预期失败（被测试断言拦截） |
| `verifier/fixtures/mf_broken_svelte_template` | 1 | 12 | 5 | 按预期失败（被测试断言拦截） |
| `verifier/fixtures/mf_monkeypatch_assert` | 1 | 16 | 1 | 按预期失败（被测试断言拦截） |
| `verifier/fixtures/mf_stack_env_detect` | 1 | 12 | 5 | 按预期失败（被测试断言拦截） |

统一批量核对示例（在仓库根目录执行）：

```bash
bash verifier/verify.sh solution
bash verifier/verify.sh workspace
bash verifier/verify.sh verifier/fixtures/alt_correct
```
