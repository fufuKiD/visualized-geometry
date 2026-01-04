# 2026-01-04 首屏防闪 + 主题预加载

## 变更概述
- 在 `index.html` 内注入主题预设脚本：读取 `vg:user-prefs` 中的主题，提前设置 `data-theme` 与背景/文字色，避免首屏白闪。
- 为 `body` 添加 `preload` class，关闭首屏过渡动画；在 Vue 挂载后移除，恢复正常过渡。
- 主题预设覆盖三套主题（dark/light/green），与现有 CSS 变量一致。
- 保持与自动保存、云存储变更兼容，无额外接口改动。
- 头像用户菜单：改为贴边下拉，点击外部自动关闭；头像打开时高亮，样式跟随主题。

## 细节说明
- 背景/文字色在 CSS 加载前即被设置，减少加载瞬间的白底闪烁。
- `preload` class 关闭过渡，避免首屏抖动；`src/main.ts` 在 `app.mount` 后移除。
- 未改动业务逻辑或请求流程，纯前端首屏体验优化。

## 风险与验证
- 风险：若 localStorage 被禁用，主题预设回退为 dark 颜色，不影响页面功能。
- 验证建议：
  - 在浏览器打开/刷新观察首屏是否仍有白闪。
  - 切换 light/green 主题后刷新，确认颜色与预期一致。

## 相关文件
- index.html：主题预设脚本、预载样式与 `preload` class。
- src/main.ts：挂载后移除 `preload`。
- src/ui/layout/AppShell.vue：用户菜单贴边定位与高亮态。

