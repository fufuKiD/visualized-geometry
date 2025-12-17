# Dev Log – UI Layout（FR7.1）

> 日期：2025-12-17
> 项目：Visualized Geometry v2
> 作者：fufuproxy + ChatGPT（GPT-5.2 Thinking）

---

## 0. 协作方式与范围说明

本 dev-log 记录 **FR7.1：UI 系统（Tailwind + 响应式）** 的实现过程，覆盖以下内容：

* FR7.1.1 响应式 UI 骨架：顶部 / 左侧工具栏 / 中心 Canvas / 右侧面板（可折叠）
* FR7.1.2 工具栏可视化按钮：点 / 线段 / 圆，并对接 `currentTool`
* FR7.1.3 全局样式修复：解决 Vue 模板默认样式导致的“白边 / 居中卡片化”

实现范围限定在 **UI 层 + store glue**：

* 不改 core 几何计算逻辑；
* 不改 Canvas 引擎绘制逻辑（只确保 UI 驱动 `currentTool`）；
* 不实现 FR7.2 的“属性面板内容/表单编辑”；
* 不实现 FR8 的 AI 推理面板。

延续 FR1–FR6 的协作模式，本阶段仍由 **fufuproxy + ChatGPT** 以结对编程形式完成：

* 我（fufuproxy）负责：

  * 在项目中接入/调整 UI 布局与组件结构（顶部/工具栏/Canvas/右侧面板）；
  * 处理 Tailwind/全局样式的显示问题（白边、背景不统一）并完成视觉修复；
  * 运行项目并进行人工视觉测试（工具切换、交互创建图元、响应式基本不崩）；
  * 在 `geometry` store 中补齐删除级联（FR4.4 的 relations/composites 一致性维护）并回归手工验证；
  * 产出本 dev-log 文档并更新任务文档勾选项。

* ChatGPT 负责：

  * 从“FR7.1 的最小可验收骨架”角度给出 UI 布局的收口标准；
  * 定位白边问题的根因（Vue 模板默认 `#app max-width/margin/padding` + `body flex center`）并提供替换方案；
  * 设计“UI 工具按钮 → store.currentTool → Canvas 交互”的对接方式；
  * 设计 FR4.4 删除后的 relations/composites 级联清理策略与实现建议；
  * 整理本 dev-log 文档结构与内容。

本文件同样归入 **FR10（开发记录）**，用于展示 FR7.1 如何与 FR4/FR6 的既有能力协同，以及为后续 FR7.2 / FR8 提供 UI 承载基础。

---

## 1. FR7.1 的目标与边界

### 1.1 目标

FR7.1 的总体目标是为 **Visualized Geometry** 搭建一套可扩展的 UI 工作台框架，满足：

* 页面结构稳定：顶部模式切换 + 左侧工具栏 + 中心 Canvas + 右侧面板；
* 工具栏提供“点/线段/圆”的可视化入口，并能真正影响 Canvas 的交互工具状态；
* 全局样式与背景一致，解决“白边/居中卡片”导致的低质观感；
* 为 FR7.2 的属性面板内容（表达式输入、属性展示/编辑）预留空间；
* 为 FR8 的 AI 推理面板预留入口（mode: basic/ai）。

### 1.2 明确不做的事情（本阶段边界）

当前阶段刻意**没有**做的事情包括：

* 不实现属性面板的具体内容与表单交互（交由 FR7.2 完成）；
* 不在本阶段引入 UI 自动化测试（布局与响应式以人工视觉测试作为验收依据）；
* 不调整几何计算/关系检测算法（FR5/FR6 已完成，本阶段只做 UI 承载与 glue）；
* 不实现 AI 推理请求与结果展示（FR8）。

---

## 2. 核心结构与文件

本次 FR7.1 主要涉及 UI / 样式 / store glue，关键文件如下（以“职责”视角归类）：

```text
src/
  assets/
    base.css                 // Vue 模板基础样式（保留或弱化）
    main.css                 // Tailwind 入口 + 全局 base layer（本次重点修改）
  stores/
    ui.ts                    // UI 状态：mode / rightPanelOpen
    geometry.ts              // 交互状态：currentTool（既有） + 删除级联补齐（FR4.4，本次补充）
  components/
    GeometryToolSelector.vue // 工具栏按钮：对接 geometry.currentTool（本次重点）
```

其中：

* `ui.ts`：只负责“界面状态”（模式、面板开关），不承载几何/交互数据；
* `geometry.ts`：承载 `currentTool`（交互工具状态），以及删除级联的场景一致性维护；
* `GeometryToolSelector.vue`：UI 工具栏入口，按钮高亮与 `currentTool` 同步；
* `main.css`：移除 Vue 模板导致的布局约束，改为“全屏工作台”基础样式。

---

## 3. 样式与布局修复要点（`src/assets/main.css`）

### 3.1 问题定位：白边/居中卡片化的根因

初始项目存在“黑色主体周围有一圈白”的问题，表现为：

* 主体区域被限制宽度并居中，四周露出页面底色；
* 桌面宽度下 body 被 flex 居中，导致 UI 难以做工作台布局。

根因来自 Vue 模板默认样式（典型的 create-vue 初始 CSS）：

* `#app { max-width: 1280px; margin: 0 auto; padding: 2rem; }`
* `@media (min-width: 1024px) { body { display:flex; place-items:center; } ... }`

这套样式适合“展示型 landing page”，但与 Visualized Geometry 的“全屏绘图工作台”冲突。

### 3.2 解决方案：移除模板布局约束 + 注入全屏 base layer

本次将 `main.css` 调整为：

* 移除/覆盖 Vue 模板的 `#app max-width/margin/padding` 与 `body flex center`；
* 声明 `html/body/#app` 100% 高度；
* 使用 Tailwind 在 base layer 里统一 `body` 的背景与文字颜色（深色主题），确保背景一致、无白边。

> 该修复属于 FR7.1 的“UI 基础设施”，能显著提升观感，并为后续 FR7.2/FR8 的面板 UI 打下基础。

---

## 4. 工具栏对接交互工具（`GeometryToolSelector.vue` + `geometry.currentTool`）

### 4.1 状态归属：工具属于交互层，因此放在 geometry store

本项目中：

* `ui store`：只管模式（basic/ai）、右侧面板开关等“界面状态”；
* `geometry store`：包含场景（points/segments/circles/relations/composites）与交互工具状态 `currentTool`。

这符合分层目标：UI 组件只负责入口与展示，交互逻辑由 store 驱动，Canvas 读取统一状态。

### 4.2 `GeometryToolSelector` 的实现策略

`GeometryToolSelector.vue` 做到：

* 读取 `geometry.currentTool` 用于按钮高亮；
* 点击按钮调用 `geometry.setCurrentTool(tool)`；
* 提供 icon + shortcut 文案，保留键盘切换与 UI 切换的一致语义。

这样形成稳定的数据流：

**点击按钮 → store.currentTool 更新 → Canvas 使用 currentTool 解释输入 → 交互行为变化**

---

## 5. FR4 的补齐说明（与 FR7.1 的协同）

虽然本 dev-log 的主题是 FR7.1，但在实际落地中，FR7.1 与 FR4 的两个挂起项天然耦合，因此在同一次迭代中顺手补齐：

### 5.1 FR4.3（工具切换 UI 化）

FR4.3 原先已完成“键盘 1/2/3”切换工具，但任务文档中仍有一条：

* “在 UI 中提供可视化工具栏按钮与图标，将当前键盘切换迁移到可视化控件（与 FR7.1 协同实现）”

本次通过 `GeometryToolSelector` 完成了这条协同项，使工具切换不再只依赖键盘。

### 5.2 FR4.4（删除级联：relations / composites 一致性维护）

FR4.4 原先已支持删除点/线段/圆，但任务文档中挂起：

* “删除时对 relations 与 composites 的级联维护策略”

本次在 `src/stores/geometry.ts` 中补齐：

* 删除点时返回本次真实删除的 id 集合（点本身 + 依赖线段 + 依赖圆）；
* 删除后清理引用已删除 id 的关系（避免 `relations.entityIds` 脏引用）；
* 重算确定性关系（FR6）使 relations 与当前场景对齐；
* 修剪 composites 的 children 引用，若 children 为空则删除该 composite。

该补齐为后续 FR7.2 的“属性面板展示关系/组合图形”扫清一致性隐患。

---

## 6. 人工视觉测试记录（替代 UI 自动化测试）

本阶段采用 **人工视觉测试 checklist** 作为验收依据（更贴合响应式/布局类工作）。

### 6.1 布局与样式

* ✅ 页面全屏铺满，无白边；深色背景一致；
* ✅ 顶部区域存在模式入口（basic/ai），UI 状态切换正常；
* ✅ 左侧工具栏可点击，按钮高亮与当前工具一致；
* ✅ 中心 Canvas 区域可见并可交互；
* ✅ 右侧面板区域存在（占位/可折叠），不会挤压到 Canvas 不可用。

### 6.2 工具切换的最小可验证行为（判断“是否生效”）

* ✅ 点工具：点击画布空白 → 创建点；
* ✅ 线段工具：依次点击两个点 → 创建线段；
* ✅ 圆工具：依次点击圆心点 + 圆上点 → 创建圆。

### 6.3 删除级联（FR4.4 回归）

* ✅ 删除点：该点相关线段、以该点为圆心的圆会同步删除；
* ✅ 删除后不会出现关系/组合的脏引用导致的异常渲染或报错。

---

## 7. 当前完成度与 FR10 对应关系

### 7.1 FR7.1 完成度

根据需求文档中的 FR7.1 描述，目前已完成：

* ✅ 响应式 UI 骨架已搭建（顶部/左栏/Canvas/右栏）；
* ✅ 工具栏 UI 按钮已对接 `currentTool`；
* ✅ 全屏样式修复完成（白边/居中卡片化问题已解决）；
* ✅ 人工视觉测试完成（记录如上）。

### 7.2 与 FR10 的关系

本 dev-log 即对应 FR10 中“针对 FR7.1 的开发记录”：

* 解释了布局/样式问题的根因与修复决策；
* 描述了 UI 工具栏如何与交互状态（`currentTool`）对接；
* 记录了人工测试 checklist 作为验收依据；
* 补充说明了与 FR4 的协同收尾（FR4.3/FR4.4）。

---

## 8. 与后续 FR 的衔接

完成 FR7.1 后，项目已具备可扩展的 UI “壳”，后续迭代可在此基础上推进：

1. **FR7.2 – 属性面板内容**

   * 展示选中对象属性（点：表达式+数值；线段：长度+角度；圆：半径/面积/周长）；
   * 将 FR4.1 中“表达式创建点的 UI 入口”落到属性面板表单；
   * 列出 FR6 的关系集合（与选中对象相关的 relations）并支持高亮联动。

2. **FR8 – AI 推理模块**

   * 在 `ui.mode === 'ai'` 时，右侧面板承载推理输入/输出；
   * 复用 FR6 的 relations 作为结构先验，提升推理稳定性；
   * 将 AI 输出的关系按需写回 scene（后续需要 relation source/merge 策略）。

---

## 9. 命名与文件组织建议

* 建议文件命名：
  `docs/dev-log/2025-12-17-ui-layout-fr7.1.md`（当前这份文档）

* 对应任务文档 `tasks-v2.md` 中，建议更新为：

  * FR7.1：

    * `[x] 实现响应式 UI 骨架（模式切换/工具栏/Canvas/右侧面板）`
    * `[x] 工具栏按钮对接 currentTool（点/线段/圆）`
    * `[x] 测试：人工视觉测试 checklist（见 dev-log）`
    * `[x] 开发记录：FR7.1 UI 布局与工具栏接入`

  * FR4.3：

    * `[x] UI 可视化工具栏按钮（与 FR7.1 协同完成）`

  * FR4.4：

    * `[x] 删除时对 relations 与 composites 的级联维护策略（本次补齐）`

至此，FR7.1 可视为已在 UI 层完成收口，并为 FR7.2 的属性面板与 FR8 的 AI 推理 UI 提供了稳定承载基础。
