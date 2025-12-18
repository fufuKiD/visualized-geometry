# Dev Log – AI 推理模块（FR8）

> 日期：2025-12-18
> 项目：Visualized Geometry v2
> 作者：fufuproxy + ChatGPT（GPT-5.2 Thinking）

---

## 0. 协作方式与范围说明

本 dev-log 记录 **FR8：AI 推理模块（AI Reasoning）** 的实现过程，覆盖以下内容：

* FR8.1 实现 AI 推理请求及返回解析（V1 contract + runtime parse）
* FR8.2 支持推理步骤（steps）与几何属性（properties）展示
* FR8.3 支持推理结果中的“新关系建议”（newRelations）展示
* FR8.4 支持“人工确认 → 写入 relations → 后续操作不丢失”
* FR8.5 测试：导出/解析/写回闭环
* FR8.6 开发记录：交互与工程边界说明

实现范围限定在 **前端模块化与交互闭环**：

* 本轮 **先用 mock reasoner** 跑通端到端（UI → store → result → apply），不接真实模型；
* 明确规划后续通过后端 `/api/reason` 接入真实 AI（避免前端暴露 key）；
* 不在本阶段追求推理“正确性/几何真实性”，优先完成契约、展示、写回与稳定性。

协作方式延续结对编程：

* 我（fufuproxy）负责：

  * 将文件按“整文件替换”方式落地到工程；
  * 在页面手动验证“运行推理/应用关系/拖拽后关系不丢失”；
  * 跑通 Vitest 并修复测试断言问题；
  * 产出本 dev-log 文档并更新任务勾选项。
* ChatGPT 负责：

  * 设计 V1 contract 与最小 runtime 校验；
  * 设计 store 作为唯一入口（UI 不直接调 reasoner/exporter）；
  * 给出 deterministic 覆盖 bug 的可验收修复方案（relations source + merge）；
  * 给出最小可验收测试集与断言修复建议。

---

## 1. FR8 的目标与边界

### 1.1 目标

FR8 的总体目标是把 “AI 推理”从概念变为可操作模块：

* 以稳定的 `VG_REASON_REQ_V1 / VG_REASON_RES_V1` 契约在前端组织数据；
* 面板展示：推理步骤 `steps`、性质列表 `properties`、警告 `warnings`；
* 将 AI 建议的新关系 `newRelations` 以 checkbox 形式呈现，支持人工确认；
* 人工确认后写回 `scene.relations`，并在后续 `FR6` 重算 deterministic 关系时不被覆盖；
* 有最小测试覆盖：导出/解析/写回不丢失。

### 1.2 明确不做的事情（本阶段边界）

* 不接入真实模型 API（后续迭代完成）；
* 不追求推理建议的几何正确性（mock 可“胡建议”，本阶段验收的是链路闭环）；
* 不实现多轮对话，只做一次性推理输出（符合需求文档“证明/过程一次性给出”的形态）。

---

## 2. 核心结构与文件

FR8 主要涉及 AI 契约、导出、reasoner、store glue 与测试：

```text
src/
  ai/
    contracts.ts           // V1 contract + parseReasoningResultV1 runtime 校验
    exportScene.ts         // exportSceneV1：将 scene 导出为 VG_SCENE_V1
    reasoner.ts            // runReasoningMock / runReasoningViaApi（后续）
  stores/
    geometry.ts            // aiStatus/aiResult/aiError + runAIReasoning/applyAIRelations
  ui/
    panels/
      PropertiesPanelAI.vue  // 只通过 store 调用（展示 + apply）
tests/
  ai/
    exportScene.spec.ts
    contracts.spec.ts
    geometry.ai.writeback.spec.ts
```

说明：

* `contracts.ts` 是“前后端/前端模块之间的协议”，也是后续接真实 AI 的最稳定接口。
* `PropertiesPanelAI.vue` 不直接 import reasoner/exporter，避免 UI 与契约漂移（store 是唯一入口）。

---

## 3. 契约设计与请求/返回解析（FR8.1）

### 3.1 V1 Scene 导出协议

引入 `ExportedSceneV1`：

* `version: "VG_SCENE_V1"`
* `points[] / segments[] / circles[] / relations[] / composites[]`

其中 relations 用：

* `entities: EntityRef[]`（例如 `segment:S_0`，而非裸 id）
* `source?: "deterministic" | "manual" | "ai"`

这样做的好处：

* AI 返回时可以携带语义类型前缀，减少“猜测 id 对应实体类型”的歧义；
* 未来扩展 circle/composite 也能一致处理。

### 3.2 返回结果协议与 runtime 校验

定义 `ReasoningResultV1`：

* `steps: string[]`
* `properties?: { key, expr }[]`
* `newRelations: ExportRelation[]`
* `warnings?: string[]`

并增加 `parseReasoningResultV1(input)` 做最小 runtime 校验，防止模型输出脏格式导致 UI 崩溃：

* version 不匹配直接 throw
* steps 不是 string[] throw
* newRelations 不是数组 throw

---

## 4. 导出实现（FR8.1）

`exportSceneV1(scene)` 的关键点：

* points 导出 `xValue/yValue`（作为数值真相），保留可选 `xExpr/yExpr`
* segments 导出 `p1Id/p2Id`
* relations 导出时把 `entityIds → EntityRef`（通过 scene 字典判断类型）
* composites 暂时输出空数组（当前 tasks-v2 的 FR8 不依赖 composite 推理）

该实现保证前端可在不改变 core 的前提下完成 AI 输入输出组织。

---

## 5. reasoner 实现与工程边界（FR8.2）

本轮提供两种入口：

* `runReasoningMock(req)`：保证链路可跑通

  * 只要场景里有两条线段就建议 `equal_length`
  * 明确：这是为了验收“交互闭环”，不是推理正确性
* `runReasoningViaApi(req)`：预留真实 AI 接口（后续实现 `/api/reason`）

### 5.1 为什么本轮不强制接真实 AI

tasks-v2.0 的 FR8 描述强调的是“请求与解析、展示、写回、测试、开发记录”，并未明确写“必须接真实模型”。因此本轮以 mock 完成交付闭环，并在 dev log 中明确后续计划。

---

## 6. “deterministic 覆盖问题”修复与写回稳定性（FR8.4 / 关键工程点）

### 6.1 问题现象

`recomputeDeterministicRelations()` 原逻辑会直接：

* 重算 deterministic 关系后 **整体替换** `scene.relations`

结果：

* 手动关系 / AI 写回关系会在任何一次“重算确定性关系”时被清空（例如拖拽点、编辑点坐标、增删图元）。

### 6.2 修复策略：relations 加 source + 合并写回

实现策略：

* 给 relation 增加隐式字段 `(rel as any).source`（本轮不强制改 core 类型）

  * 手动创建：`source = "manual"`
  * AI 写回：`source = "ai"`
  * 自动检测：`source = "deterministic"`
* `recomputeDeterministicRelations()` 改为：

  * 保留所有 `source !== "deterministic"` 的 relations
  * 只刷新 deterministic 子集
  * 最终 `relations = { ...keep, ...deterministic }`

这样保证：

* deterministic 始终与 scene 对齐
* manual/ai 不会被覆盖掉

### 6.3 写回逻辑

`applyAIRelations(rels)`：

* `EntityRef → id`（strip 掉 `point:/segment:/...` 前缀）
* 过滤掉不存在的 id（防止脏引用）
* 调用 `addManualRelation` 写入 relation primitive
* 再标记 `source="ai"`

---

## 7. UI：AI 面板展示与“人工确认”交互（FR8.2/FR8.3/FR8.4）

### 7.1 面板只通过 store 调用

`PropertiesPanelAI.vue` 的原则：

* UI 不直接 import `exportSceneV1` / `runReasoningMock`
* UI 仅调用：

  * `geometry.runAIReasoning(question?)`
  * `geometry.applyAIRelations(pickedRelations)`
  * `geometry.clearAIResult()`

这样避免：

* UI 与 contract/reasoner 的接口漂移（你之前遇到的 import 报错就是典型问题）

### 7.2 展示内容

* steps：列表展示
* properties：以 `key = expr` 展示（font-mono）
* warnings：提示块展示
* newRelations：checkbox 列表 + “应用选中关系”

### 7.3 最小验收交互

* 场景至少有两条线段 → mock 返回 1 条 newRelation
* 勾选后 apply → 写入 relations
* 拖拽/编辑触发 FR6 重算 → AI relation 仍存在

---

## 8. 测试：从“能跑”到“可回归”（FR8 checklist）

新增/替换 3 组测试：

1. `tests/ai/exportScene.spec.ts`

   * 空场景导出 version/数组正确
   * relations 导出 entity ref 正确

2. `tests/ai/contracts.spec.ts`

   * parse 对错误 version/错误类型 throw
   * parse 对合法结构通过

3. `tests/ai/geometry.ai.writeback.spec.ts`

   * apply 写回后关系存在
   * 调用 `recomputeDeterministicRelations()` 后 AI 关系仍存在（覆盖“deterministic 覆盖 bug”）

### 8.1 测试中遇到的问题与修复

* 断言写法 `p1.ok && p1.pointId` 会返回字符串（如 `"P_0"`），导致 `toBe(true)` 失败。
* 修复方式：拆开断言：

  * `expect(p1.ok).toBe(true)`
  * `expect(p1.pointId).toBeTruthy()`

最终全绿通过。

---

## 9. 当前完成度与后续计划

### 9.1 FR8 完成度（tasks-v2.0）

根据任务文档 FR8：

* ✅ 实现 AI 推理请求及返回解析，支持几何属性与推理步骤展示
* ✅ 测试：确保推理结果符合预期，并支持关系写入
* ✅ 开发记录：完成 AI 推理模块与交互设计（本文）

FR8 可在 v2.0 中收口。

### 9.2 后续迭代：接入真实 AI（计划项）

下一轮建议新增任务（FR8.1 / NFR8 类）：

* 实现后端 `/api/reason`（读取环境变量 key，做限流/校验/日志）
* 前端将 `runReasoningMock` 切换为 `runReasoningViaApi`
* 后端返回也强制满足 `ReasoningResultV1`（复用 contracts 的校验逻辑或 zod）

---

## 10. 命名与文件组织建议

* 建议文件命名：
  `docs/dev-log/2025-12-18-ai-reasoning-fr8.md`

* 对应任务文档 `tasks-v2.md` 建议更新为：

  * FR8：

    * `[x] 实现 AI 推理请求及返回解析，支持几何属性与推理步骤展示`
    * `[x] 测试：确保推理结果符合预期，并支持关系写入`
    * `[x] 开发记录：完成 AI 推理模块与交互设计`
  * 后续新增：

    * `[ ] 接入真实 AI：后端 /api/reason + 前端切换 runReasoningViaApi`

至此，FR8 在 v2.0 以“契约 + 交互闭环 + 可回归测试”的形式完成收口，并为后续真实 AI 接入预留了清晰的工程落点。
