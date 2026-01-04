# 2026-01-04 前端 AI 接入补充

## 背景
- 后端 /ai/ask 已完成鉴权、审计与速率限制，前端需要切换推理调用到后端。

## 变更
- `src/ai/reasoner.ts` 改为通过前端 backend 客户端的 `askAI` 调用后端 `/ai/ask`，保持 mock 回退，返回模型信息作为 warning。
- 调整 `tests/ai/reasoner.spec.ts`，使用 `askAI/getApiBaseUrl` 的 mock 验证新路径，去掉旧的 env+fetch 逻辑。
- 清理 VS Code 任务：去掉 Vitest 不支持的 `--runInBand`，默认 `--watch=false`，保留 fast/selective/all 任务。

## 测试
- `npm run test -- tests/ai/reasoner.spec.ts tests/expression.spec.ts --watch=false` ✅

## 待办
- 如需端到端联调，可在前端实际触发一次 AI 推理（需要登录拿 token）。
