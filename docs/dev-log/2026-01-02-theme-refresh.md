# 2026-01-02 主题与面板统一化

## 背景与对话
- 用户提出：整体主题要有明亮/护眼绿方案，Canvas 与 UI 颜色要保持一致；属性/推理面板 tabs 与按钮需要一致的选择态；AI 面板改名为“推理面板”。
- 迭代中还要求：创建/属性面板按钮统一样式提示，属性页 tabs 间距收紧且不换行。

## 实施
1) 主题体系
- 在 `src/assets/main.css` 建立暗色/明亮/护眼绿三套 CSS 变量，统一 `bg-app`/`bg-surface`/`border`/`text`/`accent`/`btn`/`pill`。
- 覆盖常用 `slate` 背景/边框/文字类，保证亮色和护眼绿不会出现深灰块。
- Canvas 容器 `.canvas-surface` 使用主题表面色；输入、按钮、pill、mode-switch 统一引用变量。

2) Canvas 与网格
- `renderScene` 根据主题设置背景色；`drawGrid` 根据主题设置网格线、轴线、标注颜色；`CanvasView` 传递主题并使用主题化 view-mode pills。

3) UI 组件
- `ModeSwitch`、属性面板 tab pills 采用统一 mode-switch 样式。
- `PropertiesPanelBasic` tabs 收紧间距、强制一行；非 tab 按钮使用 creation 样式（边框 + hover + disabled 提示）。
- `PropertiesPanelAI` 改名“推理面板”，使用主题表面/文字色，按钮使用主题变量。
- `AppShell` 主题下拉 + 默认明亮，右侧面板文案改为“推理面板”，状态行改为文本。

4) 交互吸附
- 拖拽点靠近线段/圆支持屏幕容差吸附，预览高亮（线段绿、圆蓝紫）；松开贴合。
- 新增 `docs/dev-log/2026-01-02-point-snap-to-geometry.md` 记录。

5) 文档
- `docs/shared/requirements.md` 在 FR7.1 增加多主题统一要求。
- 新增本开发记录，说明主题与面板统一化。

## 测试
- 自动化未跑（UI/样式改动）。
- 建议手动：切换暗/明/绿主题观察 Canvas/面板/按钮一致性；属性 tab 是否单行、hover/disabled 是否可见；推理面板配色与按钮提示是否正常；拖拽点到线段/圆是否吸附并高亮。

## 影响面
- UI/样式：`src/assets/main.css`，`src/ui/layout/AppShell.vue`，`src/components/ModeSwitch.vue`，`src/ui/panels/PropertiesPanelBasic.vue`，`src/ui/panels/PropertiesPanelAI.vue`。
- Canvas：`src/canvas/renderer/renderScene.ts`，`src/canvas/renderer/drawGrid.ts`，`src/canvas/CanvasView.vue`。
- 状态：`src/stores/ui.ts` 默认主题改为 light，增加主题持久化。
- 文档：`docs/shared/requirements.md`，本记录。
