# 2026-01-04 后端鉴权中间件落地

## 背景
- 之前路由各自解析 Bearer，重复查库且缺少统一上下文。
- 计划分步完善后端：先铺鉴权中间件，再做审计日志、AI 调用等。

## 变更
- 新增 `app.auth_middleware.AuthMiddleware`：统一解析 Bearer，查库加载用户信息并写入 `request.state.user`。
- 在 `app.main.create_app` 注册中间件，保证所有路由共享用户上下文。
- `get_current_user` 依赖优先复用中间件注入的用户，避免重复解析与查库。
- README “下一步填充” 标记鉴权中间件已完成并注明位置。

## 影响
- 认证链路更集中：路由与依赖可直接使用 `request.state.user`，错误码保持 `AUTH_INVALID`。
- 为后续审计日志与 AI 调用提供统一的用户上下文入口。

## 后续
- 增加审计日志（登录/存储写操作，脱敏处理）。
- 接入后端侧的 AI 调用路由，复用鉴权与限流。
- CI/部署钩子挂载 bootstrap/迁移，继续完善文档。