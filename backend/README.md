# Backend (FastAPI / Serverless) Skeleton

与前端同仓库，但后端独立在 `backend/`。当前实现已接入真实用户校验（DB + 密码哈希 + refresh jti 吊销），对齐接口规范 `docs/backend/api-spec.md`。

## 结构
- `app/main.py`：FastAPI 入口，CORS、安全头、异常封装。
- `app/routes/auth.py`：认证实现（DB 用户查验、密码哈希校验、CSRF/refresh 轮换、jti 吊销、me、基础限流）。
- `app/routes/storage.py`：存储实现（SQLite，配额/校验/删除，Idempotency-Key 落 Redis/内存缓存，含审计日志与写路由限流，分页改稳定 cursor）。
- `app/schemas.py`：Pydantic 模型（响应包裹、sceneJson schema 等）。
- `app/config.py`：环境变量加载。
- `app/security.py`：JWT 与密码哈希，含 CSRF HMAC 生成/校验（绑定 refresh jti）。
- `app/models.py`：SQLModel 表定义（User/Save）。
- `app/deps.py`：数据库依赖与 init。
- `app/rate_limit.py`、`app/idempotency.py`：Redis 优先，无法连接时自动回退内存；限流与幂等均有默认 TTL/窗口；生命周期关闭连接使用 FastAPI lifespan。
- `app/logging_utils.py`：结构化日志/audit 帮助，requestId 生成。
- `.env.example`：配置样例（默认指向 serverless Postgres + asyncpg）。
- `requirements.txt`：依赖列表。
- `tests/`：pytest 用例（auth 流程、storage CRUD）。

## 本地运行（开发）
```bash
cd backend
python -m venv .venv
source .venv/bin/activate  # Windows: .venv\\Scripts\\activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

## 运行测试
```bash
cd backend
pytest
```

## 认证链路说明（当前实现）
- 注册：`POST /auth/register`，校验密码长度>=6，用户名唯一，创建用户后直接登录态（下发 accessToken + refresh cookie + CSRF）。
- 登录：`POST /auth/login`，从 DB 按用户名查用户，校验密码哈希，返回 accessToken + refresh cookie，响应头附 `X-CSRF-Token`，允许的 refresh jti 落 session store（Redis 优先，内存回退）。
- 刷新：`POST /auth/refresh`，需 refresh cookie + `X-CSRF-Token` 头；校验 JWT、CSRF、jti 已允许后旋转 refresh，并在响应头下发新的 CSRF；旧 jti 被吊销。
- 获取用户：`GET /auth/me`，需 Bearer access token；从 DB 取用户，未命中即 401。
- 登出：`POST /auth/logout`，吊销当前 refresh jti 并清除 cookie。
- 限流：登录/刷新按 IP + 用户名/刷新独立桶，Redis 优先，内存回退。

示例（curl）：
```bash
curl -i -X POST http://localhost:8000/auth/login \
	-H "Content-Type: application/json" \
	-d '{"username":"alice","password":"your-password"}'
# 从响应头取 X-CSRF-Token:<csrf>
curl -i -X POST http://localhost:8000/auth/refresh \
	-H "X-CSRF-Token: <csrf>" \
	--cookie "refresh_token=<refresh>"
curl -i http://localhost:8000/auth/me \
	-H "Authorization: Bearer <accessToken>"
```

## 推荐数据库（Serverless）
- 首选：Neon（serverless Postgres，免费层、SSL 默认开启、冷启动快）。
- 备选：Supabase（Postgres，内置监控/存储）、AWS Aurora Serverless v2 PostgreSQL。
- 驱动：`asyncpg`（已加入 requirements）。

### 配置步骤（以 Neon 为例）
1) 在 Neon 创建项目，获取连接串，记下 `user/pass/host/port/dbname`，保持 `sslmode=require & channel_binding=require`。
2) 设置环境变量：`DATABASE_URL=postgresql+asyncpg://user:pass@host:5432/dbname?sslmode=require&channel_binding=require`。
3) 安装依赖（含 asyncpg）：
```bash
cd backend
pip install -r requirements.txt
```
4) 初始化表并可选种子 demo 用户（默认用户名/密码均为 demo，可通过参数覆盖）：
```bash
cd backend
python -m app.bootstrap
# 或自定义密码：
python -m app.bootstrap --demo-password "your-demo-pass"
# 跳过种子：
python -m app.bootstrap --skip-seed
```

### 运行
```bash
cd backend
uvicorn app.main:app --reload --port 8000
```

### 测试
```bash
cd backend
pytest
```

### 预置用户与哈希
- 直接用种子：`python -m app.bootstrap`（可用 `--demo-password` 覆盖默认密码）。
- 自定义哈希：
```bash
cd backend
python - <<'PY'
from app.security import hash_password
print(hash_password('your-password'))
PY
```
	将输出写入数据库的 `password_hash` 字段即可。

### CI/部署建议
- 部署前：执行 `python -m app.bootstrap`（或迁移工具）确保表存在并可选种子。
- 测试：CI 跑 `python -m pytest`，测试使用 sqlite+aiosqlite 与内存限流/refresh store，可快速验证认证/存储链路。

## 下一步填充
- 数据库初始化/种子：已提供 `app.bootstrap`，后续接入 CI/部署前置钩子并补充迁移/种子验证用例。
- 存储游标：已改为基于时间戳/ID 的稳定 cursor，后续补充前端对接说明。
- 鉴权中间件：**已实现**（`app.auth_middleware.AuthMiddleware`，在 `app.main.create_app` 中注册），统一解析 Bearer、查库加载用户并注入 `request.state.user`，401/错误码对齐。
- 审计日志与脱敏：**已实现**（`app.logging_utils.audit_req` 丰富 requestId/ip/UA；auth/storage 写路径均落审计），仍保持不打印敏感内容。
- AI 调用：新增 `/ai/ask`，需 Bearer 鉴权 + 用户限流（默认 10/min），调用外部大模型（默认 OpenAI 兼容），审计记录不含原文，仅记录长度/截断标记。
- 部署：**已补充指引**（见下方“部署与运维”），按 serverless 平台（Lambda/Workers）打包，并配置网关安全头/CORS/HTTPS。

## 部署与运维
- 平台建议：AWS Lambda + API Gateway（HTTP API），或 Cloudflare Workers/Pages Functions；需开启 HTTPS，关闭未授权访问。
- 环境变量：参考 `.env.example`；需提供数据库/Redis/AI Key，`CORS_ORIGINS` 仅允许可信前端域。
- 安全头：应用已内置 `Content-Security-Policy`/`X-Frame-Options`/`X-Content-Type-Options`/`Referrer-Policy` 中间件；网关层可再加 WAF/速率限制。
- CORS：使用 `settings.cors_origins` 控制前端域；部署时请勿使用 `*`，需与前端 URL 对齐且允许凭证。
- 打包：`pip install -r requirements.txt --target build/`，连同 `app/` 打包 zip 供 Lambda；Workers 可用 `wrangler`，将环境变量写入 KV/Secrets。
- 运行与冷启动：建议预置并保持最小并发（Lambda Provisioned Concurrency 或 Cloudflare Smart Placement），避免首次调用延迟。

参阅 `docs/backend/api-spec.md` 获取接口与安全细节。
