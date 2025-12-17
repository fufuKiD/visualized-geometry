# Dev Log – Properties Panel（FR7.2）

> 日期：2025-12-18
> 项目：Visualized Geometry v2
> 作者：fufuproxy + ChatGPT（GPT-5.2 Thinking）

---

## 0. 协作方式与范围说明

本 dev-log 记录 **FR7.2：属性面板内容** 的实现过程，覆盖以下内容：

* FR7.2.1 根据选中基元展示属性（点/线段/圆）
* FR7.2.2 集成表达式输入：创建点、更新点坐标（⚠️并在本阶段补齐了 FR4.1“UI 入口”那条）
* FR7.2.3 删除选中对象（对接 FR4.4）
* FR7.2.4 展示关系与联动：相关关系列表、选中 relation/composite 的详情展示
* FR7.2.5 UI 自动化测试：PropertiesPanel 组件交互闭环

实现范围限定在 **UI 层 + store glue**：

* 不改 core 的表达式解析能力（FR2）与属性计算模块（FR5）；
* 不改 Canvas renderer 与 hitTest 算法的核心语义（FR3.1/FR3.3）；
* 只通过 store 暴露能力与 UI 表单交互完成闭环；
* 不实现 FR8 的 AI 推理面板。

协作方式延续结对编程：

* 我（fufuproxy）负责：

  * 在 `PropertiesPanel.vue` 落地 UI 展示与表单交互；
  * 运行项目并完成人工交互回归；
  * 将 FR4.1 的“表达式创建点 UI 入口”在面板中补齐；
  * 接入组件测试依赖并跑通 Vitest；
  * 产出本 dev-log 文档并更新任务文档勾选项。
* ChatGPT 负责：

  * 提供 FR7.2 的“最小可验收”验收拆分与收口清单；
  * 设计选中状态归属（store single source of truth）与 UI 同步策略；
  * 给出 relation/composite 展示与“相关关系列表”的最小实现；
  * 给出 `PropertiesPanel.spec.ts` 的最小测试集与 Vitest 环境修复建议。

---

## 1. FR7.2 的目标与边界

### 1.1 目标

FR7.2 的总体目标是把 FR7.1 预留的右侧面板从“占位壳”升级为可用的属性面板：

* 选中点/线段/圆后，展示关键属性（表达式、数值、派生属性）；
* 面板内提供 **表达式创建点** 的入口（补齐 FR4.1 的 UI 任务）；
* 支持 **点表达式编辑**（并且不被拖拽同步覆盖输入）；
* 提供 **删除** 按钮删除选中对象（对接 FR4.4）；
* 展示 **与当前对象相关的关系列表**，并支持点击联动选中；
* 支持选中 `relation` / `composite` 时显示其详情（便于 FR6/FR1.5 的可视化验证）；
* 通过 Vitest + 组件测试完成最小闭环。

### 1.2 明确不做的事情（本阶段边界）

* 不引入复杂 UI 表单校验框架（保持轻量）；
* 不把 FR5 的属性计算全部迁移到 core（本阶段允许 UI 层计算长度/角度/面积等，后续可收敛）；
* 不在本阶段实现 relation 的编辑（只做展示与跳转）；
* 不实现 FR8（AI 推理输入输出）。

---

## 2. 核心结构与文件

FR7.2 主要涉及右侧面板组件与测试环境，关键文件如下：

```text
src/
  ui/
    panels/
      PropertiesPanel.vue          // 本阶段主文件：属性面板展示 + 表单交互 + 关系列表
  stores/
    geometry.ts                    // 已有：selectedId / addPointFromInput / updatePointFromExpr / deleteElementById 等
tests/
  PropertiesPanel.spec.ts          // 本阶段新增：组件测试（需要 @vue/test-utils + jsdom）
vite.config.js                     // 本阶段补齐：test.environment = "jsdom"
```

说明：

* `geometry.selectedId` 作为 **选中的唯一真相源**；
* `PropertiesPanel.vue` 只做展示与调用 store 方法，不引入额外状态机；
* 组件测试新增依赖：`@vue/test-utils` + `jsdom`，并在 Vitest 环境启用 `jsdom`。

---

## 3. 选中状态与数据流设计（FR3.3 → FR7.2 的衔接）

### 3.1 单一真相源：选中在 store 里维护

本项目中选中由 `geometry.selectedId` 表示：

* Canvas hitTest 命中 → `geometry.setSelectedId(hit.id)`
* 属性面板仅通过 `computed(selectedId)` 读取，并基于 scene 字典判断 `kind`

这种设计保证：

* Canvas/面板/快捷键/未来 AI 面板都能共享同一选中状态；
* UI 仅负责展示与触发 store action，不复制业务状态。

### 3.2 面板内部的“编辑框同步”策略

点表达式编辑需要处理一个典型冲突：

* 拖拽点会更新 `xExpr/yExpr`（或导致其变化）
* 用户正在输入时不应该被 watcher 覆盖

因此面板引入两位标记：

* `isEditFocused`：当前输入框是否 focus
* `isEditDirty`：是否已被用户修改过

同步规则：

* 切换选中点：重置编辑框为当前点表达式
* 点表达式变化时：只有在 **未 focus 且未 dirty** 时才自动同步到输入框

这使 “拖拽实时更新” 与 “用户输入编辑” 可以共存。

---

## 4. 属性展示与表单交互实现（PropertiesPanel.vue）

### 4.1 点 / 线段 / 圆 属性展示

* 点：

  * 表达式：`xExpr/yExpr`
  * 数值：`x/y`（格式化到 3 位）
  * 编辑入口：`editX/editY` + “应用/重置”
* 线段：

  * 端点显示：start/end 的 label 或 id
  * 派生：长度（hypot）、角度（atan2→deg）
* 圆：

  * 圆心显示：label 或 id
  * 半径：`radius`
  * 派生：周长 `2πr`、面积 `πr²`

> 注：派生属性本阶段直接在 UI computed 中计算，后续若要更“core-first”，可迁移到 FR5 的 properties 模块统一导出。

### 4.2 FR4.1 补齐：表达式创建点 UI 入口

面板新增“创建点”卡片：

* 两个输入框：`newX/newY`
* “创建点”按钮调用 `geometry.addPointFromInput(xExpr, yExpr)`
* 成功后自动 `setSelectedId(pointId)`，保证“创建→选中→可编辑/可删除”形成闭环
* 失败显示 `createError`

这条实际上补齐了 FR4.1 任务文档里那句“UI 中提供显式代数表达式入口”。

### 4.3 删除与选中自动清理（对接 FR4.4）

* 顶部“删除”按钮：

  * disabled：`!selectedId`
  * click：`geometry.deleteElementById(selectedId)` + `geometry.clearSelection()`
* 面板内部还有一层“存在性 watcher”：

  * 若外部删除导致 `selectedId` 不在 scene 中，自动 `clearSelection()`
  * 避免 UI 卡在不存在的 id 上

---

## 5. 关系与组合图形的展示（FR6 / FR1.5 的 UI 落地）

### 5.1 “相关关系列表”（FR7.2 明确要求）

新增 `relatedRelations`：

* 从 `geometry.scene.relations` 里筛选 `entityIds.includes(selectedId)`
* 面板显示：

  * 关系类型（符号 + 中文名）
  * 参与实体摘要（用 label/id 格式化）
* 点击某条 relation → `geometry.setSelectedId(rel.id)`，实现联动高亮与详情查看

### 5.2 选中 relation / composite 的详情面板

* relation：

  * `relationType` 展示符号与名称
  * `entityIds` 渲染成可点击按钮，点击可跳转选中对应实体
* composite：

  * `templateKey` 展示
  * `children` 列表渲染为按钮，点击跳转选中

该能力对调试 FR6 自动关系检测、以及后续 FR8 “关系作为先验”都有直接价值。

---

## 6. 测试：从“纯逻辑”扩展到“组件交互闭环”

### 6.1 新增组件测试依赖与环境

此前项目测试以 core/工具函数为主；FR7.2 引入组件测试需要：

* 安装：

  * `@vue/test-utils`
  * `jsdom`
* `vite.config.js` 增加：

  * `test: { environment: "jsdom" }`

### 6.2 `tests/PropertiesPanel.spec.ts` 的最小测试集

覆盖 5 个关键路径：

1. 未选中时提示出现、删除按钮 disabled
2. 创建点：输入表达式 → 创建成功 → 自动选中并渲染点信息
3. 编辑点：非法表达式 → 显示解析错误；修正后应用成功并更新坐标
4. 删除：删除选中点 → scene 中消失且 selection 清空
5. 相关关系：注入 relation 引用选中实体 → “相关关系”出现 → 点击后选中 relation 并显示详情

### 6.3 测试过程中遇到的问题与修复

* **组件路径误判**：面板组件实际位于 `src/ui/panels/PropertiesPanel.vue`，测试 import 需对齐该路径。
* **历史测试 hitTest 失败（非 FR7.2 逻辑本身）**：测试构造的 scene 缺少 `relations/composites` 字段导致 `Object.values(scene.relations)` 报错；通过补齐场景默认字段后恢复通过。

---

## 7. 人工交互回归（与组件测试互补）

* ✅ 选中点/线段/圆：右侧面板实时更新对应属性卡片
* ✅ 创建点：输入表达式创建后自动选中，且可继续编辑/删除
* ✅ 点编辑：拖拽点不会覆盖正在输入的 editX/editY
* ✅ 删除：删除后选中清空，面板回到“未选中提示”
* ✅ 相关关系：有关系时能列出；点击关系能跳转到关系详情；点击关系内实体能跳回实体

---

## 8. 当前完成度与 FR10 对应关系

### 8.1 FR7.2 完成度

根据任务文档 FR7.2，本阶段已完成：

* ✅ 根据选中基元展示属性（点/线段/圆）
* ✅ 集成表达式输入创建点、更新点坐标（并补齐 FR4.1 UI 入口）
* ✅ 测试：属性面板动态展示与表单同步（组件测试闭环）
* ✅ 开发记录：FR7.2 属性面板展示与编辑逻辑（本文）

### 8.2 与 FR10 的关系

本文作为 FR10 的开发记录补充：

* 解释了选中状态归属与 UI 同步策略；
* 记录了 FR4.1 在 UI 层的补齐方式；
* 给出了 relation/composite 在 UI 层的最小可视化落点；
* 记录了组件测试引入与环境修复过程。

---

## 9. 命名与文件组织建议

* 建议文件命名：
  `docs/dev-log/2025-12-17-properties-panel-fr7.2.md`

* 对应任务文档 `tasks-v2.md` 建议更新为：

  * FR7.2：

    * `[x] 根据选中基元展示属性（点/线段/圆等）`
    * `[x] 集成表达式输入创建点、更新点坐标（补齐 FR4.1 UI 入口）`
    * `[x] 测试：PropertiesPanel 组件交互闭环`
    * `[x] 开发记录：FR7.2 属性面板展示与编辑逻辑`

至此，FR7.2 可视为完成收口；右侧属性面板已从“占位”升级为可用的交互与调试入口，并为 FR8（AI 推理 UI）提供稳定承载面。
