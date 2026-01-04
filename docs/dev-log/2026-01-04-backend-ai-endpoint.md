# 2026-01-04 后端 AI 调用路由

## 背景
- 需要将前端的 AI 调用下沉到后端，避免前端暴露 API Key，并复用鉴权、限流与审计。

## 变更
- 新增配置项：`AI_API_KEY`/`AI_API_BASE`/`AI_MODEL`/`AI_TIMEOUT_SECONDS`/`AI_RATE_LIMIT_PER_MINUTE`/`AI_MAX_PROMPT_CHARS`（`.env.example` 已补充）。
- 新增路由 `/ai/ask`（需 Bearer），用户级限流默认 10/min，支持 `prompt`、可选 `mode`、`context`（均有长度限制与截断标记）。
- 通过 httpx 调用外部大模型（OpenAI 兼容 /v1/chat/completions），无 Key 时返回 503，异常按 4xx/5xx 映射。
- 审计：使用 `audit_req` 记录 requestId/IP/UA、用户、prompt/context 长度与是否截断，不落原文内容。
- `README` “下一步填充” 标记 AI 调用落地，并说明安全/限流/审计要点。

## 影响
- 前端可改为调用 `/ai/ask`，后端统一持有 Key、限流与审计。
- 调用若超时/上游异常返回 502/504，便于前端处理重试/提示。

## 后续
- 如需多模型切换，可扩展 `mode -> model` 映射；可新增 cache/idempotency 以减少重复调用。
- 可为 AI 请求增加场景摘要管道，进一步压缩上下文。