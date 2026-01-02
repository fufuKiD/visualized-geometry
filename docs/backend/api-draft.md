# 后端接口草稿（供讨论）

假设使用 FastAPI/REST，前后端分离。统一返回格式：

```json
{"ok": true, "data": {"...": "..."}}
{"ok": false, "code": "ERR_CODE", "message": "出错信息"}
```

## 认证
- 方案：短效 Access Token（Authorization: Bearer），长效 Refresh Token 置于 HttpOnly+Secure+SameSite=Lax Cookie；刷新接口需要 CSRF 头（如 `X-CSRF-Token`）。
- 速率限制：`/auth/login` 建议 IP+账号 频控，防爆破；刷新同样限流。
- 路由：
  - `POST /auth/login` body: `{ "username": "", "password": "" }`
    - 200: `{ ok: true, data: { accessToken, expiresIn, user: { id, name, avatar } } }`，同时 Set-Cookie 写 refresh token。
    - 401: 认证失败；429: 过多尝试。
  - `POST /auth/refresh` 使用 refresh cookie，头需带 `X-CSRF-Token`；返回新 accessToken（可选 rotate refresh）。
  - `POST /auth/logout` 清除 refresh cookie。
  - `GET /auth/me` 返回当前用户信息，用于前端启动态验证登录。

## 云存储（需登录）
- 数据：前端会上传场景 JSON 字符串；推荐后端做大小限额（如 1MB），可选 gzip。
- 幂等：写操作支持 `Idempotency-Key` 头，避免重复点击产生多份。
- 路由草案：
  - `GET /storage/saves` 查询列表，query: `cursor`/`pageSize`，返回 `{ items: [{ id, name, version, updatedAt, size }], nextCursor }`。
  - `POST /storage/saves` 创建/保存，body: `{ name, sceneJson, version, clientId, checksum? }`，返回 `id` 与时间戳。
  - `GET /storage/saves/{id}` 返回 `{ id, name, sceneJson, version, updatedAt }`。
  - `PUT /storage/saves/{id}` 更新同上 body。
  - `DELETE /storage/saves/{id}` 删除。

## 错误码建议
- `AUTH_INVALID` / `AUTH_EXPIRED`：401；`RATE_LIMITED`：429；`PAYLOAD_TOO_LARGE`：413；`VALIDATION_FAILED`：400；`NOT_FOUND`：404；`SERVER_ERROR`：500。

## 安全与运维
- 全站 HTTPS，CORS 仅允许可信域；OPTIONS 正常返回。
- 输入验证+限长；SQL/ORM 使用参数化；日志脱敏（不打密码/Token）。
- 关键操作审计：登录、保存、删除。
- 资源配额：限制单用户存档数量/总容量，防滥用。
- 部署：容器镜像用非 root，开启漏洞扫描；默认添加安全响应头（CSP、X-Frame-Options、X-Content-Type-Options、Referrer-Policy）。

> 此为前端需求侧的接口期望，可由后端同学据此落地/调整并维护正式文档。
