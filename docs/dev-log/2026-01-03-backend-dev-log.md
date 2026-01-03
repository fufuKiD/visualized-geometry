# 2026-01-03 后端开发记录（AI 协作）

目的：记录本日由后端同学在 AI 协助下完成的工作，便于课堂/评审证明结对开发过程。

## 背景
- 项目前端已基本完成，需要后端实现与联调。
- 选择 Python + FastAPI，计划 serverless 部署。
- 需要接口规范、最小可用后端、日志与测试。

## 今日完成（AI 协作）
- 规范文档：
  - 将接口草稿升级为正式版 [docs/backend/api-spec.md](../backend/api-spec.md)，补充前端对接要点（CSRF/Idempotency-Key 示例）。
  - 新增日志规范 [docs/backend/logging.md](../backend/logging.md)，约定审计字段与脱敏要求。
- 后端骨架与功能：
  - `backend/app/main.py` 加入安全头、CORS、GZip、请求 ID 注入、启动建表。
  - 认证：`backend/app/routes/auth.py` 提供 demo 登录/刷新/登出/me，生成 CSRF，响应头返回 X-CSRF-Token；审计日志覆盖成功/失败。
  - 存储：`backend/app/routes/storage.py` 提供 SQLite 上的存档 CRUD，校验 1MB、checksum、配额（数量/容量），写路由要求 Idempotency-Key（Redis 优先，回退内存，缓存首个响应，body 变化报 409），带审计日志。
  - 数据模型：`backend/app/models.py` 定义 User/Save；`deps.py` 建表。
  - 日志：`backend/app/logging_utils.py` 结构化日志与 requestId 生成。
  - 限流/幂等：新增 `backend/app/idempotency.py` 与 `backend/app/rate_limit.py`，Redis 优先，失败自动回退内存；/auth/login & /auth/refresh 及存储写接口已套基础限流与幂等；应用关闭时释放 Redis/DB 连接。
- 测试：
  - 新增 pytest 依赖。
  - 用例 `backend/tests/test_auth_storage.py` 覆盖登录-刷新-me、存储 CRUD、幂等重放/冲突，以及稳定 cursor 分页。
  - `backend/tests/conftest.py` 配置测试环境（SQLite test.db）。
- 说明文档：更新 `backend/README.md` 描述当前功能、运行/测试方法、已知限制。

## 与前端的关系
- 前端调用路径：
  - 登录：POST /auth/login（响应头带 X-CSRF-Token，Set-Cookie refresh）。
  - 刷新：POST /auth/refresh（需 refresh cookie + X-CSRF-Token）。
  - me：GET /auth/me（Bearer accessToken）。
  - 存储：GET/POST/PUT/DELETE /storage/saves（需 Bearer，写操作要 Idempotency-Key）。
- 前端需知：目前 auth 为 demo 账号，鉴权是 stub；Idempotency-Key 先必填但未落 Redis；分页 cursor 先用 offset；后续需前端保持头部契约即可。

## AI 参与说明
- 需求拆解、接口规范补全由 AI 提出草案并讨论确认。
- AI 生成了 FastAPI 骨架、认证/存储路由、日志工具、pytest 用例；人类同学审阅接受。
- AI 未自动提交代码，提交由人类手动执行；本记录用于证明 AI 协作过程。

## 待办（下一步）
- 接入真实用户/密码校验、refresh 吊销与限流（Redis/网关）。
- 实现 Idempotency-Key 持久化与稳定 cursor。
- 增加错误分支与配额/限流的测试用例。
- 部署到目标 serverless 平台，配置安全头/CORS/HTTPS。
