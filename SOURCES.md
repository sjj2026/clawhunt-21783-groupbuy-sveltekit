# 来源与授权说明（SOURCES）

## 1. 业务代码与题面原创来源
- 本题的 `TASK.md`、`workspace/` 初始工程（含模块关系、路由、业务种子数据与缺陷代码）、`solution/` 参考解、`verifier/` 判分器与测试夹具全部由资深工程师围绕「山野集 · 农产品团购集单与计价/库存锁定联动工作台」原创构建并脱敏。
- 业务数据（商品名称、价格、库存数字、订单规则）均为虚构示例数据，不来自任何真实企业生产库，不含真实个人身份信息、手机号、地址、生产凭证或密钥。
- 选题背景为典型的「纯前端静态团购页向 SvelteKit 全栈架构迁移（共享计价模块 + 服务端库存账本 API + SSR 页面联动）」重构迁移任务，与任何第三方商业题目无复制关系。

## 2. 开源框架与依赖许可证
- Svelte（https://github.com/sveltejs/svelte）：MIT License。
- SvelteKit（https://github.com/sveltejs/kit）：MIT License。
- Vite（https://github.com/vitejs/vite）：MIT License。
- `@sveltejs/adapter-auto`、`@sveltejs/vite-plugin-svelte`：MIT License。
- 各依赖的完整许可证文本见各自 npm 包目录内 `LICENSE` 文件；`package-lock.json` 固定全部直接/间接依赖版本。

## 3. 授权范围（覆盖 AI 模型训练、评测与改写加工）
- 作者对本题全部原创代码、测试、文档与数据授予 **MIT License**（全文见 `LICENSE`），明确授权 ClawHunt 客户及最终采购方将其用于 **AI 模型训练、模型能力评测（benchmark / eval）、提示词与轨迹构造、改写加工、二次分发及商业用途**。
- 运行要求：Node.js >= 20（本包在 Node v22.24.0 实测通过 `npm run build` 与完整 verifier）；`workspace/package.json` 与 `solution/package.json` 均为标准可独立 `npm install` 的 SvelteKit 工程。

## 可复现命令与预期矩阵（当前提交实测标准）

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
