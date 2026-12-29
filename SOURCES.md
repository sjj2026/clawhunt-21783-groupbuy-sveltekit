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
