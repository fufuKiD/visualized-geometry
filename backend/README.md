# Backend (FastAPI / Serverless) Skeleton

与前端同仓库，但后端独立在 `backend/`。当前实现为占位骨架，对齐接口规范 `docs/backend/api-spec.md`。

## 结构
- `app/main.py`：FastAPI 入口，CORS、安全头、异常封装。
- `app/routes/auth.py`：认证路由占位。
- `app/routes/storage.py`：存储路由占位。
- `app/schemas.py`：Pydantic 模型（响应包裹、sceneJson schema 等）。
- `app/config.py`：环境变量加载。
- `app/security.py`：JWT 与密码哈希。
- `app/models.py`：SQLModel 表定义（User/Save）。
- `app/deps.py`：数据库依赖与 init。
- `app/rate_limit.py`、`app/idempotency.py`：占位实现，待替换 Redis/网关方案。
- `.env.example`：配置样例。
- `requirements.txt`：依赖列表。

## 本地运行（开发）
```bash
cd backend
python -m venv .venv
source .venv/bin/activate  # Windows: .venv\\Scripts\\activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

## 下一步填充
- 登录/刷新逻辑：接 DB/Redis，校验密码、CSRF、限流。
- 存储 CRUD：接 DB，完成配额、checksum、幂等、乐观锁、权限校验。
- 限流/幂等：用 Redis/网关落地；429/409 行为按规范。
- 鉴权中间件：解析 Bearer，注入用户；未登录返回 401。
- 审计日志与脱敏：登录/保存/删除写审计，避免打印敏感信息。
- 部署：按 serverless 平台（Lambda/Workers）打包，并配置网关安全头/CORS/HTTPS。

参阅 `docs/backend/api-spec.md` 获取接口与安全细节。
