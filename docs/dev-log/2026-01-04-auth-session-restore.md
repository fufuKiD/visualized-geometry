# 2026-01-04 会话恢复与持久化

## 变更
- 前端将 accessToken + CSRF token 持久化到 `localStorage`（键 `vg:auth:v1`），刷新页面可重用。
- 新增 `useAuthStore.bootstrapFromStorage()`：启动时先同步持久化 token，再尝试 `/auth/me`，失败则静默调用 `/auth/refresh`，全部失败时清空会话。
- `/auth/refresh` 与 `/auth/me` 支持 `silent` 模式，启动自检不会弹错误提示。
- AppShell `onMounted` 首先调用 `bootstrapFromStorage`，再恢复上次场景。

## 预期体验
- 刷新/重开页面，如果浏览器仍持有 refresh cookie 且 CSRF token 已持久化，将自动恢复登录并同步用户信息。
- 若 refresh 已过期或 CSRF 缺失，会话会被清理，不弹出侵入式错误。

## 后续建议
- 如担心 accessToken 持久化带来的 XSS 风险，可改为只持久化 CSRF token，启动时仅用 refresh 获取新的 access token。
- 可在 toast 中增加“会话已恢复/失效”提示，提升可见性。
