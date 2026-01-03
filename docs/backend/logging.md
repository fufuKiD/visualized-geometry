# 后端日志与审计规范（初稿）

目标：满足排障、审计与安全需求，避免泄露敏感信息，便于 serverless 环境收集（stdout/网关）。

## 日志分类
- 应用日志：INFO/WARN/ERROR，记录关键流程状态（启动、配置加载、外部依赖健康、重要分支）。
- 审计日志：登录/刷新/登出、存档的创建/更新/删除。包含用户、IP、UA、资源 ID、时间、结果。
- 安全日志：认证失败、CSRF 失败、限流命中、幂等冲突、配额超限。

## 字段建议
- `ts`：ISO8601 UTC。
- `lvl`：INFO/WARN/ERROR.
- `event`：如 `auth.login`, `auth.refresh`, `storage.create`, `storage.delete`, `security.csrf_fail`。
- `userId`：可选，未登录则缺省。
- `ip`：从请求元信息获取，注意信任的代理头。
- `ua`：User-Agent 精简版（可截断）。
- `resourceId`：存档 ID 等。
- `result`：`ok`/`fail`。
- `reason`：错误码或简述（如 `AUTH_INVALID`, `CSRF_INVALID`, `RATE_LIMITED`）。
- `latencyMs`：可选，便于性能分析。

## 脱敏与禁止输出
- 不记录：密码、完整 token、refresh cookie、sceneJson 正文。
- token 仅可记录哈希/指纹（如 refresh jti）。
- sceneJson 可记录长度与 checksum，不落正文。
- 避免把机密（密钥、连接串）写入日志。

## 采集与落盘
- 本地/开发：输出到 stdout，方便调试。
- 生产/serverless：stdout 由平台收集（CloudWatch/Workers/ELK）；网关层的访问日志开启但做脱敏。
- 保留期按合规要求设置；避免无限增长。

## 速率与幂等观测
- 记录限流命中（路由、key、窗口参数、ip/user）。
- 幂等：记录 Idempotency-Key、userId、首个请求指纹（hash）、是否复用响应。

## 审计示例（JSON 行）
```json
{
  "ts": "2026-01-03T12:00:00Z",
  "lvl": "INFO",
  "event": "storage.create",
  "userId": "user-1",
  "ip": "203.0.113.10",
  "ua": "Chrome/120",
  "resourceId": "save-123",
  "result": "ok",
  "size": 8421,
  "checksum": "sha256:...truncated..."
}
```

## 实现建议
- 使用结构化日志（jsonlines），封装 logger 辅助方法，避免散落。
- 在中间件捕获请求上下文（ip/ua/requestId），注入到 logger。
- 审计与安全事件统一从业务层调用，便于过滤查询。
- 对上游代理头做白名单，避免伪造 IP。

## 后续计划
- 在代码中落地结构化 logger（如 `structlog` 或标准库+formatter）。
- 在 auth/storage 路由添加审计钩子（成功/失败均记）。
- 将限流/幂等落地后补充观测字段。
