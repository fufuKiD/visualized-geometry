# Dev Log – Canvas Rendering（FR3.2 & FR3.3）

> 日期：2025-12-15
> 项目：Visualized Geometry v2
> 作者：fufuproxy + ChatGPT（GPT-5.1 Thinking）

---

## 0. 协作方式与范围说明

本 dev-log 记录 **FR3.2：坐标变换** 和 **FR3.3：选中与高亮** 两个阶段的实现过程。

延续 FR1 / FR2 / FR3.1 的协作方式，本阶段仍由 **fufuproxy + ChatGPT** 以结对编程形式完成：

* 我（fufuproxy）负责：

  * 确定 FR3.2 和 FR3.3 在 `tasks-v2.md` 中的边界与需求；
  * 在本地逐步开发和调试 `src/canvas/utils/geom.ts`，实现坐标变换；
  * 在本地逐步实现高亮显示功能；
  * 实际运行 Vitest、粘贴失败日志、验证修复是否生效；
  * 决定何时可以冻结接口并撰写 dev-log。
* ChatGPT 负责：

  * 提出坐标变换与高亮的设计方案；
  * 提供高效的实现方法，保证渲染精度；
  * 协助构建可复用的高亮测试策略；
  * 整理并完成本 dev-log 文档。

---

## 1. FR3.2 和 FR3.3 的目标与边界

### 1.1 FR3.2 – 坐标变换

**目标**：实现世界坐标与屏幕坐标之间的转换，包括：

* 处理世界坐标 → 屏幕坐标的变换；
* 引入 `view`（视图状态）来进行缩放和移动。

### 1.2 FR3.3 – 选中与高亮

**目标**：在用户选择图形时，通过高亮显示反馈：

* 实现**点、线段、圆的高亮功能**；
* 根据用户点击的选择，正确反映到 `SelectionState`；
* 视觉上区分选中的图形。

---

## 2. 坐标变换与高亮的整体实现

### 2.1 目录结构

```text
src/canvas/utils/
├─ geom.ts
└─ hitTest.ts
```

### 2.2 设计原则

* **坐标变换**：通过 `worldToScreen` 函数实现世界坐标与屏幕坐标的转换。
* **高亮显示**：在 `drawPoint`, `drawSegment`, `drawCircle` 中根据 `SelectionState` 判断是否高亮图形。
* **高亮优先级**：点 > 线段 > 圆，确保点不被线段或圆遮挡。

---

## 3. FR3.2 坐标变换的实现

### 3.1 `worldToScreen` 函数

```ts
export function worldToScreen(view: ViewState, worldPos: Vec2): Vec2 {
  const x = (worldPos.x - view.center.x) * view.zoom + view.viewport.width / 2;
  const y = (worldPos.y - view.center.y) * view.zoom + view.viewport.height / 2;
  return { x, y };
}
```

该函数根据视图状态 `view`，将世界坐标转换为屏幕坐标，支持缩放与平移。

### 3.2 测试与验证

通过 `tests/geom.spec.ts` 进行测试，确保：

* 坐标转换在不同缩放级别下保持一致；
* 坐标转换能正确处理视图的平移与缩放。

---

## 4. FR3.3 选中与高亮的实现

### 4.1 高亮绘制逻辑

```ts
export function drawPoint(
  ctx: CanvasRenderingContext2D,
  point: PointPrimitive,
  scene: GeometryScene,
  view: ViewState,
  selection: SelectionState
) {
  const isSelected = selection.selectedIds.has(point.id);
  ctx.beginPath();
  ctx.arc(point.x * view.zoom + view.viewport.width / 2, point.y * view.zoom + view.viewport.height / 2, 5, 0, Math.PI * 2);
  ctx.fillStyle = isSelected ? "#2563eb" : "#111827";
  ctx.fill();
}
```

**逻辑说明**：

* 在绘制时，根据 `SelectionState` 判断点是否被选中；
* 使用蓝色（`#2563eb`）显示选中的点，默认显示为黑色（`#111827`）。

### 4.2 高亮显示顺序

```text
1. 点（优先）
2. 线段
3. 圆
```

通过此顺序确保用户点击的点优先高亮，且高亮视觉层级正确。

### 4.3 测试与验证

通过 `tests/drawPoint.spec.ts`, `tests/drawSegment.spec.ts`, `tests/drawCircle.spec.ts` 等文件，验证：

* 是否能正确高亮选中的图形；
* 是否在多个图形重叠时，正确按优先级高亮。

---

## 5. 关键工程问题：图形状态与选中管理

### 5.1 选中状态管理

在实现过程中，遇到了以下问题：高亮状态会覆盖之前的图形样式，尤其是 `ctx.lineWidth` 和 `ctx.strokeStyle` 会被多次修改。

### 5.2 解决方案

通过在每个图形的绘制方法中显式地保存和恢复 Canvas 状态，确保不同图形绘制之间不会相互干扰。例如，在绘制圆时，绘制完后会恢复之前的状态：

```ts
ctx.save(); // 保存当前状态
ctx.lineWidth = isSelected ? 3 : 1.5;
ctx.strokeStyle = isSelected ? "#2563eb" : "#111827";
// 绘制图形
ctx.restore(); // 恢复状态
```

---

## 6. 当前完成度汇总（FR3.2 & FR3.3）

### 6.1 已完成

* ✅ `worldToScreen` 坐标转换功能；
* ✅ 点、线段、圆的高亮功能；
* ✅ 选中状态管理；
* ✅ 坐标变换与高亮的完整测试。

### 6.2 未包含内容（刻意留空）

* ❌ 交互逻辑（点击、拖拽、选择）；
* ❌ 复杂的高亮联动。

---

## 7. FR3.2 & FR3.3 与后续 FR 的衔接

FR3.2 和 FR3.3 的完成为后续交互（FR4）和属性计算（FR5）提供了坚实的基础：

1. **FR4 – 交互**：

   * 依赖坐标变换和高亮功能，实现点击命中检测和交互响应。
2. **FR5 – 属性计算与高亮联动**：

   * 高亮的状态可以与属性计算结果结合，进一步扩展高亮的动态效果。

这些阶段完成后，将分别补充对应的 dev-log。

---

## 8. FR10 – 针对 FR3.2 和 FR3.3 的开发记录

本文件 `dev-log/2025-12-15-canvas-rendering-fr3-2-3-3.md` 即为：

* FR3.2（坐标变换）和 FR3.3（选中与高亮）的完整开发记录；
* 记录了从“可视化渲染”到“交互与状态管理”的关键工程决策；
* 与 FR1 / FR2 / FR3.1 / 后续 FR 保持同一文档风格与粒度。

---

