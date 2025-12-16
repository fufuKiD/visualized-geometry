# Dev Log – Interaction（FR4）

> 日期：2025-12-16  
> 项目：Visualized Geometry v2  
> 作者：fufuproxy + ChatGPT（GPT-5.1 Thinking）

---

## 0. 协作方式与范围说明

本 dev-log 记录 **FR4：交互系统（Interaction）** 的实现过程，覆盖当前已完成的部分：

- FR4.1 点创建（点击画布创建点）
- FR4.2 点拖拽移动
- FR4.3 基元创建工具（点选两点创建线段、圆）
- FR4.4 基元删除（点、线段、圆）

并明确说明哪些内容刻意留给后续 FR7、FR6 处理。

延续 FR1 / FR2 / FR3 的协作方式，本阶段仍由 **fufuproxy + ChatGPT** 以结对编程形式完成：

- 我（fufuproxy）负责：
  - 在 `tasks-v2.md` 中明确 FR4 的阶段目标和优先级；
  - 在本地逐步实现和调试 `src/stores/geometry.ts` 与 `src/canvas/CanvasView.vue`；
  - 实际运行项目、体验交互（点击创建、拖拽、工具切换、删除）；
  - 运行 Vitest、确认新增测试全绿通过；
  - 决定在何处“冻结 FR4 交互内核”，并撰写本 dev-log。

- ChatGPT 负责：
  - 设计 FR4 交互模型（默认模式与工具模式的拆分）；
  - 给出 `geometry` store 的增量改动方案（创建、拖拽、线段/圆构造、删除）；
  - 逐步引导 `CanvasView.vue` 增加 pointer 和 keyboard 事件，并保持与渲染层解耦；
  - 设计 FR4 的仓库层测试用例 `tests/geometry.fr4.interaction.spec.ts`；
  - 整理并完成本 dev-log 文档。

本文件同样归入 **FR10（开发记录）**，用于说明 FR4 的交互能力是如何在约束清晰的前提下迭代完成的。

---

## 1. FR4 的目标与边界

### 1.1 目标

FR4 的总体目标是在既有的几何基元模型（FR1）和 Canvas 渲染层（FR3）基础上，建立一个**可用、可扩展**的交互内核，支持用户通过鼠标和键盘完成基本几何构造操作：

- 点击画布创建点；
- 拖拽点更新坐标；
- 利用已有点创建线段和圆；
- 删除选中的点、线段、圆，并维护场景一致性。

这些交互主要通过 `CanvasView.vue` 和 `src/stores/geometry.ts` 来承载。

### 1.2 明确不做的事情（本阶段边界）

在当前的 FR4 阶段，我们刻意**没有实现**以下内容：

- 使用对话框 / 侧边表单进行“表达式输入创建点”的界面（只保留数据层能力）；
- 可视化工具栏（按钮）切换工具模式，暂时使用键盘数字键 `1/2/3` 替代；
- 删除时同步维护 `relations` / `composites` 的级联逻辑（留给 FR6）；
- 复杂的多选、框选、撤销重做等高级交互。

上述内容将分别在 **FR6（几何关系）** 和 **FR7（UI 系统）** 中补充和完善。

---

## 2. 交互系统的整体结构

### 2.1 主要文件和职责

```text
src/stores/geometry.ts       // 场景状态与几何操作（创建、拖拽、删除等）
src/canvas/CanvasView.vue    // 画布视图与指针、键盘交互
src/canvas/utils/hitTest.ts  // 命中检测（点 / 线段 / 圆）
src/canvas/utils/geom.ts     // 坐标变换（FR3.2 已实现）
````

* `geometry` store：作为**交互背后的数据层**，负责在 `scene` 上执行原子操作（增删改点、线段、圆）。
* `CanvasView`：作为**交互前端**，负责把 pointer / keyboard 事件转化为对 store 的调用，并维护本地视图状态（工具模式、拖拽状态、选中状态）。
* `hitTestScene`：作为**几何命中检测层**，根据当前 `viewState` 和 screen 坐标，决定用户的点击命中了什么。

### 2.2 关键状态抽象

在 `CanvasView.vue` 中，我们引入了以下几个核心状态：

* `ToolMode`：`"default" | "segment" | "circle"`

  * `default`：点击空白创建点，点击点拖动，点击任意图元选中；
  * `segment`：依次点击两个点创建线段；
  * `circle`：依次点击两个点创建圆（第一个为圆心）。

* `draggingPointId: string | null`：当前正在被拖拽的点 id。

* `pendingSegmentStartPointId: string | null`：线段工具模式中，已选为起点的点 id。

* `pendingCircleCenterPointId: string | null`：圆工具模式中，已选为圆心的点 id。

配合已有的 `viewState`（视图）和 `selectionState`（选中与悬停），形成了一个结构清晰的交互状态机。

---

## 3. FR4.1 点创建：从世界坐标点击到场景中的点

### 3.1 数据层：从世界坐标创建点

在 `src/stores/geometry.ts` 中新增：

```ts
// FR4.1: 根据世界坐标创建点 供画布点击使用
addPointAtWorldPosition(x: number, y: number): AddPointResult {
  const xExpr = x.toFixed(3);
  const yExpr = y.toFixed(3);

  return this.addPointFromInput(xExpr, yExpr);
}
```

设计要点：

* 点击画布得到的是**世界坐标**；
* 为保持与 FR1 的表达式体系一致，这里把数值格式化为三位小数的字符串，作为 `xExpr`、`yExpr`，然后复用 `addPointFromInput`；
* 这样“点击创建点”和“通过表达式创建点”走的是同一条数据管线，避免两套逻辑分叉。

### 3.2 交互层：默认模式下点击空白处创建点

在 `CanvasView.vue` 中，默认模式的点击逻辑封装在 `handlePointerDownDefault` 内部：

```ts
function handlePointerDownDefault(screenPos: Vec2) {
  const hit = hitTestScene(geometryStore.scene, viewState, screenPos);

  if (hit) {
    if (hit.kind === "point") {
      draggingPointId = hit.id;
      selectionState.selectedIds.clear();
      selectionState.selectedIds.add(hit.id);
      selectionState.hoveredId = hit.id;
      renderAll();
      return;
    }

    // 命中线段或圆：仅选中，不拖拽
    draggingPointId = null;
    selectionState.selectedIds.clear();
    selectionState.selectedIds.add(hit.id);
    selectionState.hoveredId = hit.id;
    renderAll();
    return;
  }

  // 没有命中任何图元：在空白处创建新点
  const worldPos = screenToWorld(viewState, screenPos);

  const result = geometryStore.addPointAtWorldPosition(worldPos.x, worldPos.y);

  if (result.ok && result.pointId) {
    selectionState.selectedIds.clear();
    selectionState.selectedIds.add(result.pointId);
    selectionState.hoveredId = result.pointId;
  }

  renderAll();
}
```

行为总结：

* 命中点：进入拖拽（交给 FR4.2），不创建新点；
* 命中线段或圆：只更新选中状态，不拖拽；
* 未命中任何图元：使用 `addPointAtWorldPosition` 在空白处创建新点。

---

## 4. FR4.2 点拖拽移动：保持表达式与坐标同步

### 4.1 数据层：拖拽更新点坐标

在 `geometry` store 中新增：

```ts
// FR4.2 拖拽时更新点的世界坐标
updatePointPosition(pointId: string, x: number, y: number) {
  const p = this.scene.points[pointId];
  if (!p) return;

  // 更新数值坐标
  p.x = x;
  p.y = y;

  // 同步更新表达式和求值结果 先简单用数值字符串表示
  const xExpr = x.toFixed(3);
  const yExpr = y.toFixed(3);

  p.xExpr = xExpr;
  p.yExpr = yExpr;
  p.xEval = makeParsedExpressionFallback(xExpr, x);
  p.yEval = makeParsedExpressionFallback(yExpr, y);
}
```

设计决策：

* 拖拽在当前阶段被视为“数值修改”，直接用三位小数覆盖原表达式；
* `xEval`、`yEval` 通过 `makeParsedExpressionFallback` 重新构造，确保后续计算使用新的值；
* 真正的“保持代数结构”的问题留给未来：当我们有完整表达式求导和约束时，再考虑更高级的表达式更新策略。

### 4.2 交互层：拖拽状态机

在 `CanvasView.vue` 中：

* 按下时命中点，将 `draggingPointId` 设置为该点 id；
* 移动时，如果当前工具为 `default` 且 `draggingPointId` 不为空，则更新该点坐标；
* 松开或离开画布时，清空 `draggingPointId`。

关键片段：

```ts
function onPointerMove(evt: PointerEvent) {
  const canvas = canvasRef.value;
  if (!canvas || !ctx) return;

  const screenPos = getCanvasScreenPos(evt, canvas);

  if (currentTool === "default" && draggingPointId) {
    const worldPos = screenToWorld(viewState, screenPos);
    geometryStore.updatePointPosition(draggingPointId, worldPos.x, worldPos.y);
    renderAll();
    return;
  }

  const hit = hitTestScene(geometryStore.scene, viewState, screenPos);
  selectionState.hoveredId = hit ? hit.id : undefined;
  renderAll();
}

function onPointerUp(evt: PointerEvent) {
  if (evt.type === "pointerup" && evt.button !== 0) return;
  draggingPointId = null;
}
```

这样保证了：

* 拖拽只在默认模式下生效（工具模式更专注于图元创建）；
* 每一帧移动都通过 store 更新数据，再由渲染层重绘，数据与画面同步。

---

## 5. FR4.3 基元创建工具：从两点构造线段和圆

### 5.1 工具模式与键盘切换

为了避免在 FR4 阶段提前引入复杂 UI，我们在 `CanvasView` 中先使用键盘数字键实现工具切换：

```ts
type ToolMode = "default" | "segment" | "circle";
let currentTool: ToolMode = "default";

let pendingSegmentStartPointId: string | null = null;
let pendingCircleCenterPointId: string | null = null;

function handleKeyDown(evt: KeyboardEvent) {
  if (evt.key === "1") {
    currentTool = "default";
    pendingSegmentStartPointId = null;
    pendingCircleCenterPointId = null;
    return;
  }

  if (evt.key === "2") {
    currentTool = "segment";
    pendingSegmentStartPointId = null;
    pendingCircleCenterPointId = null;
    return;
  }

  if (evt.key === "3") {
    currentTool = "circle";
    pendingSegmentStartPointId = null;
    pendingCircleCenterPointId = null;
    return;
  }

  // Delete / Backspace 在 FR4.4 中处理
}
```

这为之后 FR7 的工具栏按钮提供了一个清晰的接口：只需要把按钮点击映射到 `currentTool` 即可，无需重写交互逻辑。

### 5.2 数据层：基于点创建线段和圆

在 `geometry` store 中新增：

线段：

```ts
// FR4.3: 使用已有两个点创建线段 供画布交互使用
addSegmentBetweenPoints(startPointId: string, endPointId: string): AddLineResult {
  if (startPointId === endPointId) {
    return { ok: false, message: "起点和终点不能是同一个点" };
  }

  const p1 = this.scene.points[startPointId];
  const p2 = this.scene.points[endPointId];

  if (!p1 || !p2) {
    return { ok: false, message: "线段端点不存在" };
  }

  const id = makeId("S", this.nextIdCounter++);
  const label = `${p1.label ?? "P"}${p2.label ?? "P"}`;

  const segment: Segment = {
    id,
    type: "segment",
    label,
    startPointId,
    endPointId,
  };

  this.scene.segments[id] = segment;

  return { ok: true, segmentId: id };
}
```

圆：

```ts
// FR4.3: 以一个点为圆心 另一个点在圆上 创建圆
addCircleFromPoints(centerPointId: string, radiusPointId: string): AddCircleResult {
  if (centerPointId === radiusPointId) {
    return { ok: false, message: "圆心和圆上点不能是同一个点" };
  }

  const center = this.scene.points[centerPointId];
  const rp = this.scene.points[radiusPointId];

  if (!center || !rp) {
    return { ok: false, message: "圆心或圆上点不存在" };
  }

  const dx = rp.x - center.x;
  const dy = rp.y - center.y;
  const r = Math.hypot(dx, dy);

  if (!Number.isFinite(r) || r <= 0) {
    return { ok: false, message: "半径必须为正数" };
  }

  const rExpr = r.toFixed(3);

  const id = makeId("C", this.nextIdCounter++);
  const circle: Circle = {
    id,
    type: "circle",
    label: undefined,
    centerPointId,
    radiusExpr: rExpr,
    radiusEval: makeParsedExpressionFallback(rExpr, r),
    radius: r,
  };

  this.scene.circles[id] = circle;

  return { ok: true, circleId: id };
}
```

### 5.3 交互层：点击两点创建图元

线段模式：

```ts
function handlePointerDownSegment(screenPos: Vec2) {
  const hit = hitTestScene(geometryStore.scene, viewState, screenPos);
  if (!hit || hit.kind !== "point") {
    return;
  }

  const pointId = hit.id;

  if (!pendingSegmentStartPointId) {
    pendingSegmentStartPointId = pointId;
    selectionState.selectedIds.clear();
    selectionState.selectedIds.add(pointId);
    selectionState.hoveredId = pointId;
    renderAll();
    return;
  }

  if (pendingSegmentStartPointId === pointId) {
    // 第二次点到同一个点 当作取消
    pendingSegmentStartPointId = null;
    selectionState.selectedIds.clear();
    selectionState.hoveredId = undefined;
    renderAll();
    return;
  }

  const result = geometryStore.addSegmentBetweenPoints(
    pendingSegmentStartPointId,
    pointId
  );

  pendingSegmentStartPointId = null;

  if (result.ok && result.segmentId) {
    selectionState.selectedIds.clear();
    selectionState.selectedIds.add(result.segmentId);
    selectionState.hoveredId = result.segmentId;
  }

  renderAll();
}
```

圆模式：

```ts
function handlePointerDownCircle(screenPos: Vec2) {
  const hit = hitTestScene(geometryStore.scene, viewState, screenPos);
  if (!hit || hit.kind !== "point") {
    return;
  }

  const pointId = hit.id;

  if (!pendingCircleCenterPointId) {
    pendingCircleCenterPointId = pointId;
    selectionState.selectedIds.clear();
    selectionState.selectedIds.add(pointId);
    selectionState.hoveredId = pointId;
    renderAll();
    return;
  }

  if (pendingCircleCenterPointId === pointId) {
    // 再次点同一点 取消
    pendingCircleCenterPointId = null;
    selectionState.selectedIds.clear();
    selectionState.hoveredId = undefined;
    renderAll();
    return;
  }

  const result = geometryStore.addCircleFromPoints(
    pendingCircleCenterPointId,
    pointId
  );

  pendingCircleCenterPointId = null;

  if (result.ok && result.circleId) {
    selectionState.selectedIds.clear();
    selectionState.selectedIds.add(result.circleId);
    selectionState.hoveredId = result.circleId;
  }

  renderAll();
}
```

`onPointerDown` 根据当前工具模式进行分发：

```ts
function onPointerDown(evt: PointerEvent) {
  const canvas = canvasRef.value;
  if (!canvas || !ctx) return;
  if (evt.button !== 0) return;

  evt.preventDefault();

  const screenPos = getCanvasScreenPos(evt, canvas);

  if (currentTool === "segment") {
    handlePointerDownSegment(screenPos);
    return;
  }

  if (currentTool === "circle") {
    handlePointerDownCircle(screenPos);
    return;
  }

  handlePointerDownDefault(screenPos);
}
```

---

## 6. FR4.4 基元删除：保持场景结构的一致性

### 6.1 数据层：统一删除入口与依赖清理

在 `geometry` store 中新增删除相关接口：

```ts
export interface DeleteResult {
  ok: boolean;
  message?: string;
}
```

删除实现：

```ts
// 删除一个点 以及依赖它的线段和圆
deletePointAndDependents(pointId: string) {
  const point = this.scene.points[pointId];
  if (!point) {
    return;
  }

  const segIdsToRemove: string[] = [];
  for (const seg of Object.values(this.scene.segments)) {
    if (seg.startPointId === pointId || seg.endPointId === pointId) {
      segIdsToRemove.push(seg.id);
    }
  }
  for (const sid of segIdsToRemove) {
    delete this.scene.segments[sid];
  }

  const circleIdsToRemove: string[] = [];
  for (const circle of Object.values(this.scene.circles)) {
    if (circle.centerPointId === pointId) {
      circleIdsToRemove.push(circle.id);
    }
  }
  for (const cid of circleIdsToRemove) {
    delete this.scene.circles[cid];
  }

  delete this.scene.points[pointId];
}

// 删除一条线段
deleteSegment(segmentId: string) {
  if (!this.scene.segments[segmentId]) {
    return;
  }
  delete this.scene.segments[segmentId];
}

// 删除一个圆
deleteCircle(circleId: string) {
  if (!this.scene.circles[circleId]) {
    return;
  }
  delete this.scene.circles[circleId];
}

// 根据 id 删除图元 供画布调用
deleteElementById(targetId: string): DeleteResult {
  if (this.scene.points[targetId]) {
    this.deletePointAndDependents(targetId);
    return { ok: true };
  }

  if (this.scene.segments[targetId]) {
    this.deleteSegment(targetId);
    return { ok: true };
  }

  if (this.scene.circles[targetId]) {
    this.deleteCircle(targetId);
    return { ok: true };
  }

  return {
    ok: false,
    message: "未找到要删除的图元",
  };
}
```

当前阶段，`relations` 与 `composites` 的清理刻意留空，计划在 FR6 确定关系与组合图形的数据结构之后统一处理。

### 6.2 交互层：选中 + Delete 的删除流程

在 `CanvasView.vue` 中，默认模式对点击的处理已支持：

* 命中点：拖拽；
* 命中线段或圆：只更新选中状态。

新增的删除逻辑：

```ts
function handleDeleteSelected() {
  const ids = Array.from(selectionState.selectedIds);
  if (ids.length === 0) {
    return;
  }

  for (const id of ids) {
    geometryStore.deleteElementById(id);
  }

  selectionState.selectedIds.clear();
  selectionState.hoveredId = undefined;
  draggingPointId = null;
  pendingSegmentStartPointId = null;
  pendingCircleCenterPointId = null;

  renderAll();
}
```

并在 `handleKeyDown` 中接入：

```ts
if (evt.key === "Delete" || evt.key === "Backspace") {
  handleDeleteSelected();
}
```

最终行为：

* 用户点击一个点、线段或圆使其进入选中状态；
* 按下键盘 Delete 或 Backspace 时，该图元会被删除；
* 删除点时，其相关的线段与以其为圆心的圆会一并删除。

---

## 7. 测试策略与当前覆盖范围

本阶段新增测试文件：

* `tests/geometry.fr4.interaction.spec.ts`

主要覆盖以下行为：

* 点创建：`addPointAtWorldPosition` 能根据世界坐标创建点，并正确设置数值坐标与表达式；
* 点拖拽：`updatePointPosition` 能更新点的 `x`、`y` 与表达式字段，并保持求值结果一致；
* 线段创建：`addSegmentBetweenPoints` 能基于两个已有点创建线段，端点 id 正确；
* 圆创建：`addCircleFromPoints` 能基于圆心点和圆上点创建圆，半径为两点距离，`radiusExpr` 正常；
* 删除点及依赖：`deleteElementById` 删除点时，同时删除所有依赖该点的线段与以其为圆心的圆，其他点不受影响；
* 单独删除线段和圆：`deleteElementById` 能仅删除指定线段或圆，不影响点对象。

当前 Vitest 运行结果：所有 FR4 相关测试均为绿色通过，为后续 UI 层和关系层的扩展提供了稳定基础。

---

## 8. 当前完成度汇总（FR4）

### 8.1 已完成

* FR4.1

  * 点击画布空白处创建点；
  * 数据层支持从世界坐标创建点，并复用表达式创建逻辑。

* FR4.2

  * 默认模式下点击点进入拖拽；
  * 拖拽过程中实时更新点坐标与表达式，画布联动刷新。

* FR4.3

  * 通过键盘数字键 `1/2/3` 切换工具模式（默认、线段、圆）；
  * 线段工具：依次点击两个点创建线段；
  * 圆工具：依次点击两个点创建圆（圆心 + 圆上点）。

* FR4.4

  * 支持选中点、线段、圆；
  * 按 Delete / Backspace 删除选中的图元；
  * 删除点时自动清理依赖该点的线段和以其为圆心的圆；
  * 仓库层删除逻辑已被测试覆盖。

### 8.2 刻意留空（下一阶段处理）

* 表达式输入界面（通过表单创建点 / 线段 / 圆），计划在 FR7 的 UI 和属性面板中实现；
* `relations` 与 `composites` 删除时的完整级联逻辑，计划在 FR6 统一设计；
* 更高级的交互（多选、框选、撤销重做等），留给更靠后的迭代。

---

## 9. FR4 与后续 FR 的衔接

在 FR4 完成后，Visualized Geometry 已经具备一个基本可用的几何交互内核：

* 用户可以在画布上创建、拖拽点；
* 可以用两点构造线段和圆；
* 可以选择和删除图元，保持场景数据结构不出现明显悬空对象。

这为后续迭代提供了直接依托：

1. **FR5 – 属性计算（Computed Properties）**

   * 依赖当前场景中的点、线段、圆；
   * 可以在拖拽点时实时更新长度、角度、半径等属性并展示。

2. **FR6 – 几何关系检测（Deterministic Relations）**

   * 在已有交互之上检测平行、垂直、相等等关系；
   * 删除与拖拽时同步维护关系与约束。

3. **FR7 – UI 系统（Tailwind + 响应式）**

   * 基于 `currentTool`、`selectionState` 和几何仓库动作；
   * 实现真正的工具栏按钮、属性面板和表达式输入界面；
   * 将当前键盘驱动的交互模式转化为更直观的可视界面。

---

## 10. FR10 – 针对 FR4 的开发记录

本文件建议命名为：

`dev-log/2025-12-16-interaction-fr4.md`

用于：

* 记录 FR4（交互系统）从设计到实现、再到测试的完整过程；
* 明确哪些能力已完成，哪些能力刻意留给后续 FR；
* 与已有的 FR1 / FR2 / FR3 系列 dev-log 保持同一风格与粒度，为后续论文撰写和系统重构提供可追溯的工程依据。

---