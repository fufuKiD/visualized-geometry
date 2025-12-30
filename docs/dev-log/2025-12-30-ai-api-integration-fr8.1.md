# 2025-12-30 AI 接入迭代（FR8 增量）

## 背景
- 需求：将 AI 推理从 mock 过渡到真实 API 接入，支持超时/重试/禁用回退，并在 UI 提示“结果由模型生成，需人工确认”；前端可配置 base URL。
- 相关模块：`src/ai/reasoner.ts`、`src/ui/panels/PropertiesPanelAI.vue`、`src/env.d.ts`、`.env.example`、`tests/ai/reasoner.spec.ts`。

## 改动
- `runReasoningWithFallback`：
  - 新增可配置 endpoint 解析：优先 `VITE_REASON_API_URL`，否则用 `VITE_REASON_API_BASE_URL` + `VITE_REASON_API_PATH`（默认 `/api/reason`）。
  - 支持 `process.env` 读取，便于测试和非 Vite 运行。
  - 新增超时、重试(`VITE_REASON_API_MAX_RETRY`)、可禁用 mock 回退(`VITE_REASON_ALLOW_MOCK_FALLBACK`)。
- `getReasonerRuntimeInfo`：暴露运行态信息（endpoint、是否允许回退、当前模式 api-only/api-with-fallback/mock-only），供 UI 展示。
- UI：PropertiesPanelAI 增加显著提示“结果由模型生成，需人工确认”。
- UI：显示当前推理模式徽标与目标 endpoint，便于确认是否已指向真实后端。
- UI：新增“运行参数”区，可在前端会话内切换是否允许回退、调节最大重试次数（与 .env 默认值配合）。
- 环境示例：新增 `.env.example` 说明配置项；`env.d.ts` 补齐类型。
- 测试：`tests/ai/reasoner.spec.ts` 写入 `process.env`，修正 Chai 断言写法，确保可验证 API 成功与回退分支。

## 问题 & 解决
- `Vitest` 在 Windows cmd 下报 “No test suite found” & PowerShell 执行策略阻断：改用 Git Bash 运行，问题消失。
- TypeScript 提示 `process` 未定义：`tsconfig.json` 添加 `node` 类型并安装 `@types/node` 解决。
- 警告断言时报 `Invalid Chai property: some`：改为对数组调用 `.some(...)` 并在 `expect` 外返回布尔。

## 测试
- Git Bash：`npx vitest run --reporter dot` 全量通过（93 tests, 21 files）。

## 后续建议
- UI 侧可提供“禁用回退/重试次数”开关，与新配置联动。
- 文档需跟进实际后端接口协议（若有变更）。
- 未来切回 cmd 时，可再排查 shell integration 配置，但当前 Git Bash 可用。

## 追加增量（示例/持久化/可观测性）
- AI 面板新增“填充示例问题”和“追加示例场景”便捷按钮，便于验证链路。
- 运行参数（回退、重试）持久化到 localStorage，提供“恢复默认”（对齐 .env）按钮。
- API 错误展示附带状态码与返回体片段，成功时显示最近一次调用耗时（ms）。
