# Dev Log – Canvas Rendering（FR3.1）

> 日期：2025-12-15
> 项目：Visualized Geometry v2
> 作者：fufuproxy + ChatGPT（GPT-5.1 Thinking）

---

## 0. 协作方式与范围说明

本 dev-log 记录 **FR3.1：Canvas 渲染层（不含交互、不含坐标变换）** 的实现过程。

延续 FR1 / FR2 的协作方式，本阶段仍由 **fufuproxy + ChatGPT** 以结对编程形式完成：

* 我（fufuproxy）负责：

  * 明确 FR3.1 在 `tasks-v2.md` 中的边界（**只做渲染，不做交互**）；
  * 在本地逐步创建 `src/canvas/renderer/**` 目录结构；
  * 实际运行 Vitest、粘贴失败日志、验证修复是否生效；
  * 决定何时可以冻结接口并撰写 dev-log。
* ChatGPT 负责：

  * 提出 Canvas 渲染层的职责拆分方案；
  * 给出 `drawPoint / drawSegment / drawCircle / renderScene` 的初始设计；
  * 协助将“Canvas 状态机”这一隐性问题显式化，并转化为可测试方案；
  * 整理本 dev-log 文档。

本文件属于 **FR10（开发记录）** 的一部分，用于证明 FR3.1 是在明确设计约束下完成的。

---

## 1. FR3.1 的目标与边界

### 1.1 目标

FR3.1 的目标是建立一个**最小但结构稳定**的 Canvas 渲染层，用于：

* 将 **FR1 的几何基元**（Point / Segment / Circle）渲染到 HTML5 Canvas；
* 与 store / core 层保持**只读关系**；
* 为后续 FR3.2（坐标变换）与 FR4（交互）提供可靠基础。

### 1.2 明确不做的事情（边界约束）

在 FR3.1 阶段**刻意不做**：

* ❌ 交互（点击、拖拽、命中测试）
* ❌ 世界坐标 → 屏幕坐标变换（pan / zoom）
* ❌ 约束高亮、关系可视化
* ❌ Canvas 事件监听

这些能力将分别在 **FR3.2 / FR4 / FR5** 中实现。

---

## 2. Canvas 渲染层的整体结构

### 2.1 目录结构

```text
src/canvas/renderer/
├─ drawPoint.ts
├─ drawSegment.ts
├─ drawCircle.ts
└─ renderScene.ts
```

设计原则：

* **一个文件只渲染一种 Primitive**
* `renderScene` 只负责调度，不包含具体绘制细节

### 2.2 类型依赖关系

渲染层完全复用 FR1 的类型定义：

* `PointPrimitive`
* `SegmentPrimitive`
* `CirclePrimitive`
* `GeometryScene`
* `SelectionState`

所有文件均使用：

```ts
import type { ... } from "@/core/geometry/types";
```

避免 runtime 引入与循环依赖。

---

## 3. 渲染顺序与分层决策

### 3.1 统一渲染顺序

在 `renderScene` 中明确约定：

```text
Circle → Segment → Point
```

原因：

* 点始终位于最上层，避免被线或圆遮挡；
* 后续 FR4（交互）中，点通常拥有最高点击优先级；
* 为未来加入 Relation / Annotation 预留清晰插入位置。

### 3.2 `renderScene` 的职责

```ts
export function renderScene(
  ctx: CanvasRenderingContext2D,
  scene: GeometryScene,
  view: ViewState,
  selection: SelectionState
)
```

仅负责：

* 清空画布；
* 设置背景；
* 按顺序调用 `drawCircle / drawSegment / drawPoint`。

不负责：

* 状态计算；
* 高亮逻辑本身；
* scene 的修改。

---

## 4. 各 Primitive 的绘制实现

### 4.1 Point（FR3.1.1）

`drawPoint.ts` 的职责：

* 使用 `(x, y)` 绘制圆点；
* 根据 `SelectionState` 控制是否高亮；
* 可选绘制 label（调试用途）。

特点：

* 点是最简单的 Canvas 图元；
* 但为后续交互（拖拽）预留了视觉强化接口。

对应测试：`tests/drawPoint.spec.ts`

---

### 4.2 Segment（FR3.1.2）

`drawSegment.ts` 的职责：

* 从 `scene.points` 中解析端点坐标；
* 绘制一条线段；
* 根据 selection 决定线宽与颜色。

关键约束：

* renderer 不处理端点缺失的逻辑；
* 若端点不存在，直接跳过绘制。

对应测试：`tests/drawSegment.spec.ts`

---

### 4.3 Circle（FR3.1.3）

`drawCircle.ts` 的职责：

* 从 `scene.points` 中解析圆心坐标；
* 使用 `circle.radius` 绘制圆周；
* 额外绘制一个“圆心十字”作为辅助标记。

这一模块在测试阶段暴露了一个**关键工程问题**（见下一节）。

---

## 5. 关键工程问题：Canvas 是“状态机”

### 5.1 问题现象

在 `drawCircle` 的单元测试中，最初尝试直接断言：

```ts
expect(ctx.lineWidth).toBe(3);
```

但测试始终失败，实际输出为：

```text
Before setting lineWidth: 1.5
After setting lineWidth: 3
lineWidth: 1.5
```

即：

* 圆周绘制时 `lineWidth` 确实被设置为 3；
* 但函数结束时 `lineWidth` 又回到了 1.5。

### 5.2 原因分析

CanvasRenderingContext2D 是一个**隐式状态机**：

* 后续绘制（圆心十字）会**覆盖之前的样式状态**；
* 因此，**函数结束时的 ctx 状态并不能代表主要图元的绘制状态**。

这意味着：

> **不能用“最终 ctx 状态”来判断某个图元是否正确高亮。**

---

## 6. 测试策略的调整（FR3.1 的关键收获）

### 6.1 错误的测试方式（被放弃）

* ❌ 断言 `drawCircle` 执行完后的 `ctx.lineWidth`
* ❌ 假设 Canvas 是“无状态”的

### 6.2 正确的测试方式（最终采用）

**在 `stroke()` 调用时捕获状态快照。**

在 `tests/utils.ts` 中构造 mock context：

```ts
stroke() {
  snapshots.push({
    lineWidth,
    strokeStyle
  });
}
```

并在测试中约定：

* `strokes[0]`：主图元（圆周 / 线段）
* `strokes[1]`：辅助绘制（圆心十字）

### 6.3 测试收益

* 测试不再依赖 Canvas 的最终状态；
* 明确区分“绘制时刻的语义”；
* 为后续复杂图元（多次 stroke）提供通用测试范式。

对应测试：`tests/drawCircle.spec.ts`

---

## 7. 当前完成度汇总（FR3.1）

### 7.1 已完成

* ✅ `drawPoint`
* ✅ `drawSegment`
* ✅ `drawCircle`
* ✅ `renderScene`
* ✅ 全部渲染相关测试通过（42 / 42）

### 7.2 未包含内容（刻意留空）

* hit-test
* drag / click
* pan / zoom
* relation 可视化

---

## 8. FR3.1 与后续 FR 的衔接

FR3.1 结束时，系统已经具备：

* 一个**纯渲染、可测试、无副作用**的 Canvas 层；
* 明确的 drawX 责任边界；
* 可复用的 Canvas mock 与测试策略。

下一步计划：

1. **FR3.2 – 坐标系统**

   * world → screen 变换
   * view matrix / pan / zoom
2. **FR4 – 交互**

   * 点的命中测试
   * 拖拽与选择
3. **FR5 – 属性计算与高亮联动**

这些阶段完成后，将分别补充对应 dev-log。

---

## 9. FR10 – 针对 FR3.1 的开发记录

本文件 `dev-log/2025-12-15-canvas-rendering-fr3-1.md` 即为：

* FR3.1（Canvas Rendering）的完整开发记录；
* 记录了从“能画出来”到“可测试、可维护”的关键工程决策；
* 与 FR1 / FR2 / 后续 FR 保持同一文档风格与粒度。

---
