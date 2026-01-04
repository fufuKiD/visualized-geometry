# 2026-01-04 云存储对接落地（FR9）

## 背景
- 后端已提供认证与存储接口（`/auth/*` + `/storage/saves`）。前端此前仅有本地存档和 mock 登录，需要接入真实接口。

## 本次改动
- 新增后端 API 客户端 [src/api/backend.ts](../../src/api/backend.ts)
  - 统一封装登录/刷新/me、存储 CRUD，支持 Idempotency-Key 生成、CSRF 头透传、UTF-8 体积测量（1MB 上限）。
  - 返回格式统一 `{ok,data}` / `{ok:false,code,message}`，附带响应状态码与 CSRF 头。
- 认证状态改为使用真实接口 [src/stores/auth.ts](../../src/stores/auth.ts)
  - login/refresh/me/logout 走后端；管理 access token + CSRF token；登录成功后调用 me 同步用户信息。
- 云存储接入 [src/ui/panels/PropertiesPanelBasic.vue](../../src/ui/panels/PropertiesPanelBasic.vue)
  - 登录后“云保存/云加载/删除”调用后端；保存时导出 `VG_SCENE_V1`，校验 1MB 上限，自动生成 Idempotency-Key 与 clientId。
  - 云列表拉取 `/storage/saves`，可加载单个存档；删除云存档使用后端接口。
- 几何仓库新增从导出场景恢复的能力 [src/stores/geometry.ts](../../src/stores/geometry.ts)
  - `loadFromExportedScene` 将后端 `sceneJson` 重建到当前场景，并刷新 deterministic 关系。
- 环境变量声明补充 `VITE_API_BASE_URL` [src/env.d.ts](../../src/env.d.ts)。
- 全局提示与自动刷新
  - 新增全局 toast 组件替换 window.alert，提示登录失败等：见 [src/stores/toast.ts](../../src/stores/toast.ts)、[src/ui/components/ToastHost.vue](../../src/ui/components/ToastHost.vue)、[src/ui/layout/AppShell.vue](../../src/ui/layout/AppShell.vue)。
  - 后端客户端支持 401 自动 refresh + 重试，单次刷新防抖，并向 Auth store 同步 token：见 [src/api/backend.ts](../../src/api/backend.ts)、[src/stores/auth.ts](../../src/stores/auth.ts)。

## 已知未完成 / 下一步
- 云列表分页：目前只取第一页；如需滚动加载可接入 nextCursor。

## 手动验证建议
- 登录：使用 demo 账号登录，检查登录失败提示；成功后右上角显示用户名首字母。
- 云保存：在属性面板输入名称后点击“云保存”，预期提示“已云保存”，并在列表显示，大小/时间正确。
- 云加载：点击云记录“加载”，应把场景替换为云端存档内容。
- 云删除：点击“删除”后记录消失；重复删除返回错误提示。
- 体积保护：构造超过 1MB 的场景发送应提示体积超限（不调用后端）。
