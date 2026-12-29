# 异构正确实现盲写验证记录

- 目的：验证客户验收标准第 4 条「不同正确实现均通过」，并检验 `TASK.md` 公开契约是否足够完整，避免「不看参考解就写不出导出名/字段」的盲盒题。
- 方法：委托独立编码子代理（独立上下文），仅允许读取 `TASK.md` 与根 `package.json`，**严格禁止读取 `solution/`、`workspace/`、`verifier/` 或运行 `verify.sh`**，在隔离目录独立实现一套完整 SvelteKit 工程。
- 盲写实现差异点：
  - 库存账本内部结构、计价 reduce 风格、内部辅助函数名均与参考解不同；
  - 页面拆分为独立子组件并通过 `$lib/...` 别名导入渲染（参考解未拆子组件）；
  - 实现过程未运行本包 verifier（防止针对测试硬编码拟合）。
- 真实验证命令与结果（由出题方在盲写完成后执行）：
  - `bash verifier/verify.sh <盲写工程目录>` → **exit 0，17 tests / 17 pass / 0 fail**，耗时约 8.9 秒。
  - 该盲写源码已脱去 `node_modules`/构建缓存后作为第二异构参考收入 `verifier/fixtures/alt_correct_blind/`，并在 `python3 verifier/run_matrix.py` 中与 `solution`、内置 `alt_correct` 一同回归通过（见 `adversarial-matrix.txt`）。
