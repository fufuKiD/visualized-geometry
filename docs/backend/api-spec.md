# 后端接口规范（正式版，Python / Serverless / FastAPI）

面向前后端分离，计划以 FastAPI（Python）+ 无服务器部署（如 AWS Lambda + API Gateway / Cloudflare Workers + D1/R2）为主。本文档用于冻结接口与安全要求，便于前后端联调。

## 全局约定
- 认证：短效 Access Token（Bearer JWT），长效 Refresh Token 写入 HttpOnly+Secure+SameSite=Lax Cookie，刷新接口需 CSRF 头 `X-CSRF-Token`。
- 响应包裹：成功 `{ "ok": true, "data": { ... } }`；失败 `{ "ok": false, "code": "ERR_CODE", "message": "human readable" }`。
- 时间戳：ISO 8601 UTC（如 `2026-01-03T12:00:00Z`）。
- 分页：cursor 模式（稳定 keyset，按 updatedAt desc, id desc）。请求 query：`cursor`/`pageSize`（默认 20，最大 100）。响应：`items`, `nextCursor`（无更多则 null/缺省）；`nextCursor` 为 base64(urlsafe) 编码的 `updatedAt|id`。
- 压缩与大小：请求/响应可开启 gzip；`sceneJson` 原文上限 1 MB（超出 413）。
- 幂等：写操作头 `Idempotency-Key`（必填，<=64 字符），有效期 24h，同一用户+Key 返回首个响应；body 变化则 409。
- 速率限制（建议，可按部署微调）：`/auth/login` IP+用户名 5/min；`/auth/refresh` IP 20/min；其他写接口 IP 60/min，用户 120/min。
- 错误码映射：401 `AUTH_INVALID`/`AUTH_EXPIRED`；403 `CSRF_INVALID`/`CSRF_MISSING`；404 `NOT_FOUND`；409 `IDEMPOTENT_MISMATCH`/`VERSION_CONFLICT`；413 `PAYLOAD_TOO_LARGE`；422/400 `VALIDATION_FAILED`；429 `RATE_LIMITED`；500 `SERVER_ERROR`。
- 安全头：`Content-Security-Policy: default-src 'self'`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: same-origin`，全站 HTTPS。
- CORS：仅允许可信前端域，允许凭证（cookies），预检 OPTIONS 正常返回。
- 日志与隐私：登录/保存/删除写审计日志（时间、用户、IP、UA、资源 ID），不记录密码/Token/完整场景内容（仅记录长度与 checksum）。
- 数据库：推荐 Postgres（生产）/SQLite（开发）+ SQLAlchemy/SQLModel；如需大文件可落对象存储。
- Content-Type：请求/响应 `application/json; charset=utf-8`。
- CSRF：仅 refresh 路由需要；token 与 refresh 绑定。

## 头部/返回通用
- 认证：`Authorization: Bearer <accessToken>`（除 login/refresh/logout）。
- CSRF：`X-CSRF-Token: <token>` 仅 refresh；值与 refresh token 绑定。
- 幂等：`Idempotency-Key: <key>` 适用于 POST/PUT/DELETE；缺失返回 400。
- 压缩：建议设置 `Accept-Encoding: gzip`；服务器按需压缩。
- Set-Cookie（refresh）：`HttpOnly; Secure; SameSite=Lax; Path=/auth/refresh; Max-Age=2592000`。

## 数据模型（后端持久化视角）
- User: `id`, `username`, `name`, `avatar`, `password_hash`, `created_at`, `updated_at`。
- Save: `id` (uuid), `owner_id`, `name`, `version` (int, 前端传)，`scene_json` (text)，`updated_at`, `size` (bytes)，`checksum` (可选 sha256)，`client_id`（前端唯一标识，用于去重/诊断）。
- 配额：每用户最大存档数量（默认 100）与总容量（默认 50 MB）；超限返回 `PAYLOAD_TOO_LARGE` 或业务 400。

## sceneJson 规范（与前端导出结构对齐）
- 版本：`version` 固定 `VG_SCENE_V1`。
- 类型定义：对应前端 `ExportedSceneV1`（参考 src/ai/contracts.ts）。
- JSON Schema（简化版）：

```json
{
  "type": "object",
  "required": ["version", "points", "segments", "circles", "relations", "composites"],
  "properties": {
    "version": { "const": "VG_SCENE_V1" },
    "points": {
      "type": "array",
      "items": {
        "type": "object",
        "required": ["id", "label", "xValue", "yValue"],
        "properties": {
          "id": { "type": "string", "minLength": 1 },
          "label": { "type": "string" },
          "xExpr": { "type": ["string", "null" ] },
          "yExpr": { "type": ["string", "null" ] },
          "xValue": { "type": "number" },
          "yValue": { "type": "number" }
        }
      }
    },
    "segments": {
      "type": "array",
      "items": {
        "type": "object",
        "required": ["id", "p1Id", "p2Id"],
        "properties": {
          "id": { "type": "string" },
          "p1Id": { "type": "string" },
          "p2Id": { "type": "string" },
          "label": { "type": ["string", "null"] }
        }
      }
    },
    "circles": {
      "type": "array",
      "items": {
        "type": "object",
        "required": ["id", "centerId", "radiusValue"],
        "properties": {
          "id": { "type": "string" },
          "centerId": { "type": "string" },
          "radiusExpr": { "type": ["string", "null"] },
          "radiusValue": { "type": "number", "minimum": 0 },
          "label": { "type": ["string", "null"] }
        }
      }
    },
    "relations": {
      "type": "array",
      "items": {
        "type": "object",
        "required": ["id", "type", "entities"],
        "properties": {
          "id": { "type": "string" },
          "type": { "enum": ["parallel", "perpendicular", "equal_length", "collinear", "concurrent"] },
          "entities": {
            "type": "array",
            "items": { "type": "string", "pattern": "^(point|segment|circle|composite):.+$" },
            "minItems": 2
          },
          "source": { "enum": ["deterministic", "manual", "ai"], "default": "deterministic" }
        }
      }
    },
    "composites": {
      "type": "array",
      "items": {
        "type": "object",
        "required": ["id", "type", "points", "segments"],
        "properties": {
          "id": { "type": "string" },
          "type": { "type": "string" },
          "points": { "type": "array", "items": { "type": "string" } },
          "segments": { "type": "array", "items": { "type": "string" } },
          "relations": { "type": "array", "items": { "type": "string" } }
        }
      }
    }
  }
}
```

示例 sceneJson：

```json
{
  "version": "VG_SCENE_V1",
  "points": [
    {"id": "P1", "label": "A", "xExpr": "0", "yExpr": "0", "xValue": 0, "yValue": 0},
    {"id": "P2", "label": "B", "xExpr": "1", "yExpr": "0", "xValue": 1, "yValue": 0}
  ],
  "segments": [
    {"id": "S1", "p1Id": "P1", "p2Id": "P2", "label": "AB"}
  ],
  "circles": [],
  "relations": [
    {"id": "R1", "type": "collinear", "entities": ["point:P1", "point:P2"]}
  ],
  "composites": []
}
```

## 认证模块
- `POST /auth/login`
  - Body: `{ "username": "string", "password": "string" }`
  - 成功 200: `{ ok: true, data: { accessToken, expiresIn, user: { id, name, avatar } } }`，Set-Cookie: refresh token（HttpOnly, Secure, SameSite=Lax, Path=/auth/refresh, Max-Age=30d）。
  - 失败：401 `AUTH_INVALID`；429 `RATE_LIMITED`；422 `VALIDATION_FAILED`（缺字段）。
- `POST /auth/refresh`
  - 需携带 refresh cookie，头 `X-CSRF-Token` 与 refresh 里的 token 绑定。
  - 成功 200: `{ ok: true, data: { accessToken, expiresIn } }`；可选 rotate refresh（同样 Set-Cookie 覆盖）。
  - 失败：401 `AUTH_EXPIRED`/`AUTH_INVALID`；403 `CSRF_INVALID`; 429 `RATE_LIMITED`。
- `POST /auth/logout`
  - 清除 refresh cookie（Set-Cookie Max-Age=0）。返回 `{ ok: true }`。
- `GET /auth/me`
  - 需 Bearer access token。返回 `{ ok: true, data: { id, name, avatar } }`。

Access Token 建议 15–30 分钟有效；Refresh 30 天。服务端存储 refresh token 的 jti/指纹以支持吊销。密码校验需统一常量时间比较，错误提示模糊处理。

## 场景存储模块（需登录）
- `GET /storage/saves`
  - Query: `cursor`, `pageSize`。
  - 响应 200: `{ ok: true, data: { items: [{ id, name, version, updatedAt, size }], nextCursor } }`。
- `POST /storage/saves`
  - 头：`Idempotency-Key` 必填。
  - Body: `{ name: string, sceneJson: string, version: int, clientId: string, checksum?: string }`
  - 校验：sceneJson 需可解析 JSON；长度 <= 1 MB；version 为非负整数；如带 checksum，使用 sha256 校验，不一致返回 400 `VALIDATION_FAILED`。
  - 响应 200: `{ ok: true, data: { id, updatedAt } }`。
- `GET /storage/saves/{id}`
  - 响应 200: `{ ok: true, data: { id, name, sceneJson, version, updatedAt, size } }`；404 `NOT_FOUND`。
- `PUT /storage/saves/{id}`
  - 同 POST，需 `Idempotency-Key`。
  - 支持乐观并发：如传 `version`, 服务端可比对旧版本，冲突返回 409 `VERSION_CONFLICT`。
- `DELETE /storage/saves/{id}`
  - 响应 200: `{ ok: true }`；404 `NOT_FOUND`。

## 接口详细说明
### 认证
- `POST /auth/login`
  - 请求体：`{ "username": "string", "password": "string" }`
  - 头：`Content-Type: application/json`
  - 成功 200：`{ ok: true, data: { accessToken: "...", expiresIn: 1800, user: { id, name, avatar } } }`，并 Set-Cookie 写 refresh。
  - 失败：401 `AUTH_INVALID`; 429 `RATE_LIMITED`；422 `VALIDATION_FAILED`（缺字段）。
- `POST /auth/refresh`
  - 需 refresh cookie + `X-CSRF-Token`。
  - 成功 200：`{ ok: true, data: { accessToken, expiresIn } }`；可选 rotate refresh。
  - 失败：401 `AUTH_EXPIRED`/`AUTH_INVALID`; 403 `CSRF_INVALID`; 429 `RATE_LIMITED`。
- `POST /auth/logout`
  - 清空 refresh cookie。返回 `{ ok: true }`。
- `GET /auth/me`
  - Bearer 鉴权。返回当前用户。

### 存储
- `GET /storage/saves`
  - Query: `cursor`, `pageSize`（默认 20, 上限 100）。
  - 成功 200：`{ ok: true, data: { items: [{ id, name, version, updatedAt, size }], nextCursor } }`。
- `POST /storage/saves`
  - 头：`Idempotency-Key` 必填；`Content-Type: application/json`。
  - 体：`{ name, sceneJson, version, clientId, checksum? }`
  - 校验：sceneJson 必须符合上方 Schema；长度 <= 1 MB；如有 checksum，用 sha256 校验。
  - 成功 200：`{ ok: true, data: { id, updatedAt } }`。
  - 失败：400/422 `VALIDATION_FAILED`；409 `IDEMPOTENT_MISMATCH`；413 `PAYLOAD_TOO_LARGE`；429 `RATE_LIMITED`。
- `GET /storage/saves/{id}`
  - 成功 200：`{ ok: true, data: { id, name, sceneJson, version, updatedAt, size } }`。
  - 失败：404 `NOT_FOUND`。
- `PUT /storage/saves/{id}`
  - 与 POST 相同的校验和幂等要求。
  - 若启用乐观并发：请求体可包含 `expectedVersion`（int），若与存储版本不一致返回 409 `VERSION_CONFLICT`。
- `DELETE /storage/saves/{id}`
  - 成功 200：`{ ok: true }`；失败：404 `NOT_FOUND`。

当前实现说明（dev）：
- 数据库使用 SQLite（见 `.env.example` 的 `DATABASE_URL`）；存储列表 cursor 已为稳定 keyset（`updatedAt desc, id desc`，base64url 编码 `updatedAt|id`）。
- Idempotency-Key 已接入 Redis（如不可用则回退内存，TTL 24h），同一用户+方法+路径+key：首个请求保存 fingerprint+响应，重放返回首个响应，body 变化返回 409 `IDEMPOTENT_MISMATCH`；DELETE 亦要求 Idempotency-Key。
- 登录/刷新与存储写接口已加基础限流（Redis 优先，回退内存；登录 IP/用户名 5/min、刷新 IP 20/min、写接口 IP 60/min + 用户 120/min），超限返回 429 并附 `Retry-After`。
- 用户鉴权仍为 stub（从 access token 的 sub 构造用户）；login 仍为 demo 账号，后续接真实用户库。
- 时间戳全部为 UTC aware（`...Z`），响应沿用同一格式；refresh 响应头会刷新 `X-CSRF-Token`。

### 响应示例
成功：
```json
{
  "ok": true,
  "data": {
    "id": "c7e2f2d8-7f3c-4c8b-a1b1-9f3b6b7a2c11",
    "updatedAt": "2026-01-03T12:00:00Z"
  }
}
```

失败：
```json
{
  "ok": false,
  "code": "VALIDATION_FAILED",
  "message": "sceneJson exceeds 1MB"
}
```

### Idempotency-Key 行为
- 对 POST/PUT/DELETE 必填；记录 (userId, key) -> 请求摘要与首个响应，窗口 24h。
- 若相同 key 且 body 完全一致：直接返回首次响应（状态码与 body 一致）。
- 若相同 key 但 body 不同：409 `IDEMPOTENT_MISMATCH`。

### Rate Limit 行为
- 触发限流返回 429，带标准 `Retry-After` 头（秒）。
- 可在 API Gateway/Edge 层实现，后端重复校验作为兜底。

## 安全补充（Serverless 考量）
- 无状态：所有状态存于 DB/Redis；不要依赖本地文件；日志写外部或 stdout（由平台收集）。
- 速率限制与幂等：在 API Gateway/Edge 或 Redis 完成；若无 Redis，可用 DynamoDB/Upstash 兼容接口。
- CSRF：仅 refresh 路由需要；前端从 cookie 读取 refresh，手动携带 CSRF 头。
- 冷启动：首包尽量精简依赖；禁用不必要的重型库；可使用 Pydantic v2 + uvicorn 标准处理。
- 密钥管理：JWT 密钥、DB、Redis、CORS 白名单、配额均来自环境变量/Secrets Manager。

## 测试与契约
- 提供 OpenAPI/Swagger，供前端联调；PR 变更需同步文档。
- 自动化：使用 pytest + httpx 编写契约测试，覆盖认证流、配额、幂等、校验、错误码映射。
- Mock：可提供本地 SQLite/Redis mock 配置，方便前端离线联调。

## 错误码表

| code | http | 说明 |
| --- | --- | --- |
| AUTH_INVALID | 401 | token 无效或登录失败 |
| AUTH_EXPIRED | 401 | token 过期 |
| CSRF_MISSING | 403 | 缺少 CSRF 头 |
| CSRF_INVALID | 403 | CSRF 不匹配 |
| NOT_FOUND | 404 | 资源不存在 |
| IDEMPOTENT_MISMATCH | 409 | 相同 Idempotency-Key 但 body 变化 |
| VERSION_CONFLICT | 409 | 版本冲突（乐观锁） |
| PAYLOAD_TOO_LARGE | 413 | sceneJson 超限或配额超限 |
| VALIDATION_FAILED | 400/422 | 参数或 schema 校验失败 |
| RATE_LIMITED | 429 | 触发限流 |
| SERVER_ERROR | 500 | 未预期的服务端错误 |

## 环境变量（建议）
- `APP_ENV`: `dev`/`prod`
- `JWT_SECRET` / `JWT_ALG`（如 HS256）
- `ACCESS_TTL_SECONDS`（默认 1800）
- `REFRESH_TTL_SECONDS`（默认 2592000）
- `CSRF_SECRET`（如使用双重提交 cookie 策略）
- `DATABASE_URL`（Postgres/SQLite URL）
- `REDIS_URL`（用于限流/幂等/会话吊销）
- `CORS_ORIGINS`（逗号分隔）
- `MAX_SCENE_BYTES`（默认 1048576）
- `MAX_SAVES_PER_USER`（默认 100）
- `MAX_TOTAL_BYTES_PER_USER`（默认 52428800）

## 安全与合规 checklist
- 全站 HTTPS，HSTS（可在网关）
- CORS 白名单 + 允许凭证
- 默认安全头已开启（CSP/XFO/XCTO/Referrer-Policy）
- 登录与刷新接口限流；错误提示不区分用户名/密码错误
- Refresh token 存指纹，支持吊销；登出/密码重置后吊销所有 refresh
- CSRF 仅对 refresh 路由要求；其他路由走 Bearer，不依赖 cookies
- sceneJson 校验 JSON + Schema + 长度；记录 checksum，不落日志正文
- 幂等键记录首个响应；冲突返回 409
- 审计：登录/保存/删除记 user/ip/ua/resourceId/timestamp
- 日志脱敏：不打印密码、token、cookie、sceneJson 内容

## Serverless 部署要点
- 平台：AWS Lambda + API Gateway（或 Cloudflare Workers + KV/DO/R2，或 Vercel/Netlify Functions）
- API Gateway：启用 WAF、限流、CORS、HTTPS only；可下发安全头
- 数据：Postgres 可用 RDS/Aurora Serverless；Redis 用 Elasticache/Upstash；对象存储用 S3/R2（如后续存大文件）
- 冷启动：使用 Python 3.11，最小依赖；尽量避免重型科学计算库
- 打包：zip/容器镜像（非 root），启用漏洞扫描
- 可观测性：采集请求时延/错误率/限流命中；集中日志到 CloudWatch/Workers Analytics；设置报警（5xx、认证失败过量、限流爆发）

## 开发与联调流程建议
- 优先实现认证链路（login/refresh/me/logout），完成后放出试用环境
- 落地 storage CRUD 与幂等；完成配额与大小校验
- 提供 OpenAPI 文档与示例 curl；前端可用 swagger JSON 生成 client
- 编写契约测试覆盖 happy path 与错误分支；本地/CI 运行 pytest
- 发布后开启试用环境压测与安全测试（限流、CSRF、SQL 注入、越权）

## 前端对接要点与示例
- 登录：`POST /auth/login`，成功后从响应头读取 `X-CSRF-Token`，后续 refresh 时作为请求头；Access Token 作为 Bearer。demo 账号：`demo/demo`（仅开发）。
- 刷新：`POST /auth/refresh`，需要 refresh cookie + `X-CSRF-Token` 头；返回新的 accessToken，响应头会下发新的 CSRF，需覆盖旧值。
- me：`GET /auth/me`，携带 Bearer access token 校验登录态。
- 写操作（存储）：调用前生成 `Idempotency-Key`（如 uuid），放在请求头，避免重复点击；校验错误码 409/413/429 等。
- 场景体积：`sceneJson` 原文上限 1MB，超过返回 413。

示例 curl（登录 -> 刷新 -> 获取 me）：

```bash
curl -i -X POST http://localhost:8000/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"demo","password":"demo"}'

# 假设响应头里有 X-CSRF-Token: <csrf>
curl -i -X POST http://localhost:8000/auth/refresh \
  -H "X-CSRF-Token: <csrf>" \
  --cookie "refresh_token=<refresh-from-set-cookie>"

curl -i http://localhost:8000/auth/me \
  -H "Authorization: Bearer <accessToken>"
```
