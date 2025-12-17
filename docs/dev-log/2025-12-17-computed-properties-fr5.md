# Dev Log – Computed Properties（FR5）

> 日期：2025-12-17
> 项目：Visualized Geometry v2
> 作者：fufuproxy + ChatGPT（GPT-5.1 Thinking）

---

## 0. 协作方式与范围说明

本 dev-log 记录 **FR5：属性计算（Computed Properties）** 的实现过程，覆盖以下内容：

* FR5.1 点：数值坐标
* FR5.2 线段：长度、与 X 轴夹角
* FR5.3 圆：半径、周长、面积
* FR5.4 组合图形：边集、周长、面积

实现范围限定在 **core 层的确定性几何计算**：

* 不依赖 Canvas 渲染；
* 不依赖 Pinia store；
* 不依赖 AI 推理模块；
* 只关注已经在 FR1/FR2 中建立好的几何基元与表达式求值结果。

延续 FR1–FR4 的协作模式，本阶段仍由 **fufuproxy + ChatGPT** 以结对编程形式完成：

* 我（fufuproxy）负责：

  * 根据需求在项目中创建 `src/core/geometry/properties.ts` 与对应测试 `tests/properties.spec.ts`；
  * 将属性计算函数接入现有 `GeometryScene` 与 `Point/Segment/Circle/Composite` 类型；
  * 运行 Vitest，确认新增测试用例全部通过；
  * 在本地验证属性结果（长度、角度、面积）是否符合直观几何预期；
  * 确认 FR5 的接口适合在后续 FR7 属性面板中直接复用。

* ChatGPT 负责：

  * 以“core 纯函数”的视角设计 FR5 属性计算模块的整体 API；
  * 保持与现有 `types.ts` / `point.ts` / `segment.ts` / `circle.ts` / `composite.ts` 一致的类型体系；
  * 设计组合图形在当前数据结构下的“可落地”计算策略（基于 children 中线段顺序）；
  * 编写 `properties.ts` 与 `properties.spec.ts` 的初版代码与注释；
  * 整理本 dev-log 文档。

本文件同样归入 **FR10（开发记录）**，用于展示 FR5 是如何在既有架构约束下完成、并且与后续 UI / AI 推理保持良好衔接的。

---

## 1. FR5 的目标与边界

### 1.1 目标

FR5 的总体目标是为 **core 几何层** 提供一套稳定的“几何属性计算工具集”，满足：

* 对点、线段、圆、组合图形的属性计算 **完全在前端本地完成，确定性且可测试**；
* 所有属性计算函数都是 **纯函数（pure function）**，只依赖输入参数和基础 `Math`；
* 计算接口与 `GeometryScene` / `PointPrimitive` / `SegmentPrimitive` / `CirclePrimitive` / `CompositeShape` 的类型紧密对齐，便于后续在 store / UI 层复用；
* 为 FR7 属性面板与 FR8 AI 推理提供统一的“数值真相”（ground truth）。

### 1.2 明确不做的事情（本阶段边界）

当前阶段刻意**没有**做的事情包括：

* 不在 UI 中展示这些属性（展示部分交由 FR7 统一实现）；
* 不在 store 中增加“缓存字段”，例如把长度、面积写回 Scene，只提供**按需计算**函数；
* 不处理“带约束的动态属性”（例如：由关系推导出的等长、等角等，这属于 FR6 的范围）；
* 不为所有可能的 Composite 模板（矩形、正多边形等）做专门几何封装，只提供基础多边形周长+面积计算。

---

## 2. 核心结构与文件

本次 FR5 新增了两个核心文件：

```text
src/
  core/
    geometry/
      properties.ts   // FR5 属性计算核心模块（纯函数）
tests/
  properties.spec.ts  // FR5 的 Vitest 测试用例
```

其中：

* `properties.ts`：以 `PointPrimitive` / `SegmentPrimitive` / `CirclePrimitive` / `CompositeShape` 以及整棵 `GeometryScene` 为输入，输出几何属性；
* `properties.spec.ts`：用一系列经典几何场景（如 3-4-5 直角三角形）验证长度、角度、面积计算的正确性。

设计上，**core 层只关心数据结构与数学公式**，实际如何在 UI 中展示、是否需要国际化、数值格式（几位小数）等问题都留给后续 FR7 处理。

---

## 3. `src/core/geometry/properties.ts` 设计细节

### 3.1 基础类型与工具函数

首先定义一个最小的二维向量结构 `Vec2Like`，便于在后续工具函数之间复用：

```ts
// 任何拥有 x / y 数值坐标的对象，都可以被看作 Vec2Like
export interface Vec2Like {
  x: number;
  y: number;
}
```

同时，为所有后续几何计算准备两个基础函数：

```ts
/** 计算两点之间的欧氏距离 */
export function distanceBetween(a: Vec2Like, b: Vec2Like): number {
  const dx = b.x - a.x;        // 两点横坐标之差
  const dy = b.y - a.y;        // 两点纵坐标之差
  return Math.hypot(dx, dy);   // 等价于 sqrt(dx*dx + dy*dy)，数值更稳定
}

/** 使用 shoelace 公式计算多边形面积 */
export function computePolygonArea(points: Vec2Like[]): number {
  const n = points.length;
  if (n < 3) return 0;         // 顶点数 < 3 无法构成有面积的多边形

  let sum = 0;
  for (let i = 0; i < n; i++) {
    const p = points[i];               // 当前顶点
    const next = points[(i + 1) % n];  // 下一个顶点（最后一个与第一个首尾相连）
    sum += p.x * next.y - next.x * p.y;
  }

  // 面积公式：area = 1/2 * |sum|
  return Math.abs(sum) / 2;
}
```

这两个工具函数被线段长度、组合图形周长与面积等多处复用，保证数学逻辑集中、后续维护成本低。

---

### 3.2 FR5.1 点：数值坐标

`PointPrimitive` 在 FR1 中已经包含了表达式 `xExpr/yExpr` 与求值后的数值坐标 `x/y`。
因此点的属性计算非常直接，只需要把数值坐标作为属性统一暴露：

```ts
export interface PointProperties {
  x: number;
  y: number;
}

/** FR5.1：点属性计算（暴露数值坐标） */
export function computePointProperties(
  point: PointPrimitive
): PointProperties {
  return {
    x: point.x,  // 数值 x 坐标
    y: point.y,  // 数值 y 坐标
  };
}
```

同时，为方便在 UI / store 中使用，增加了一个基于 `GeometryScene` + `pointId` 的便捷版本：

```ts
export function computePointPropertiesById(
  scene: GeometryScene,
  pointId: GeometryId
): PointProperties {
  const p = scene.points[pointId];
  if (!p) {
    throw new Error(`computePointPropertiesById: 找不到点 ${pointId}`);
  }
  return computePointProperties(p);
}
```

**设计决策：**

* 点的“属性”不再重复定义表达式信息，只把“数值真相”暴露出来；
* 具体表达式展示仍由 FR7 属性面板负责，这里保持 core 层职责单一、纯数学。

---

### 3.3 FR5.2 线段：长度与夹角

线段属性需要提供：

* `length`：线段长度（基于端点数值坐标）；
* `angleRad`：与 X 轴正向夹角（弧度，范围 -π ~ π）；
* `angleDeg`：与 X 轴正向夹角（角度，范围 -180° ~ 180°）。

属性类型如下：

```ts
export interface SegmentProperties {
  length: number;    // 线段长度
  angleRad: number;  // 弧度制角度
  angleDeg: number;  // 角度制角度
}
```

核心计算函数：

```ts
import { computeSegmentLength } from "./segment";

export function computeSegmentProperties(
  segment: SegmentPrimitive,
  scene: GeometryScene
): SegmentProperties {
  const p1 = scene.points[segment.startPointId];  // 起点
  const p2 = scene.points[segment.endPointId];    // 终点

  if (!p1 || !p2) {
    throw new Error(
      `computeSegmentProperties: 线段 ${segment.id} 的端点不存在。`
    );
  }

  // 长度复用 FR1 中已经实现的 computeSegmentLength，保持单一来源
  const length = computeSegmentLength(segment, scene.points);

  const dx = p2.x - p1.x;      // 水平方向分量
  const dy = p2.y - p1.y;      // 垂直方向分量

  // atan2(dy, dx) 返回从 X 轴正向旋转到向量 (dx, dy) 的弧度
  const angleRad = Math.atan2(dy, dx);

  // 弧度转角度：rad * 180 / PI
  const angleDeg = (angleRad * 180) / Math.PI;

  return {
    length,
    angleRad,
    angleDeg,
  };
}
```

同样提供 `computeSegmentPropertiesById(scene, segmentId)` 便捷调用版本，便于在属性面板里直接用 “场景 + 选中 id” 获取结果。

**设计决策：**

* 长度统一复用 `computeSegmentLength`，防止不同地方出现重复实现；
* 角度使用 `Math.atan2`，可以区分象限，避免只返回 0~π 导致方向信息丢失；
* 不在这里处理“规范到 0~180°”等显示层逻辑，交给 FR7 UI 自行决定。

---

### 3.4 FR5.3 圆：半径、周长、面积

在 FR1 中，`CirclePrimitive` 已经包含了：

* `radiusExpr`：半径表达式；
* `radiusEval`：表达式解析结果；
* `radius`：表达式在当前 context 下求值得到的数值半径。

FR5 使用的是数值半径 `radius`，并统一提供周长与面积：

```ts
export interface CircleProperties {
  radius: number;
  circumference: number;
  area: number;
}

/** FR5.3：圆的属性计算 */
export function computeCircleProperties(
  circle: CirclePrimitive
): CircleProperties {
  // 防御性处理：即使 radius 为负，也取绝对值保证几何意义合理
  const r = Math.abs(circle.radius);

  // 周长公式：C = 2πr
  const circumference = 2 * Math.PI * r;

  // 面积公式：S = πr²
  const area = Math.PI * r * r;

  return {
    radius: r,
    circumference,
    area,
  };
}
```

同样提供 `computeCirclePropertiesById(scene, circleId)` 的便捷版本。

**设计决策：**

* 圆在创建时已经对 `radius <= 0` 抛错，这里再次用 `Math.abs` 做一层防御，可以容忍未来可能的手工修改；
* 属性计算只关心“当前半径数值”，不再重复做表达式求值。

---

### 3.5 FR5.4 组合图形：边集、周长、面积

当前版本的 `CompositeShape` 结构较为抽象：

```ts
export interface CompositeShape extends BasePrimitive {
  type: 'composite';
  children: GeometryId[];  // 子实体 ID 列表（点、线段、圆、关系都可能）
  templateKey?: string;
}
```

**没有**直接存储“顶点顺序”或“边界线段序列”，因此本次 FR5 做了一个**清晰但保守的约定**：

> 在当前实现中，`CompositeShape.children` 中如果包含线段 ID，
> 则这些线段按 children 中的顺序构成图形的边界（polygon boundary）。

因此：

* 边集 `edges` 基于 `children` 中的线段构造；
* 多边形顶点列表则取每条边的 `startPointId` 对应的点坐标；
* 要求调用方在构造 Composite 时保证 children 顺序是“沿边界走一圈”的顺序。

#### 3.5.1 边属性结构

```ts
export interface CompositeEdgeProperties {
  segmentId: GeometryId;    // 边对应的线段 ID
  startPointId: GeometryId; // 起点 ID
  endPointId: GeometryId;   // 终点 ID
  length: number;           // 边长
}
```

#### 3.5.2 边集构造函数

```ts
export function buildCompositeEdges(
  composite: CompositeShape,
  scene: GeometryScene
): CompositeEdgeProperties[] {
  const edges: CompositeEdgeProperties[] = [];

  for (const childId of composite.children) {
    const seg = scene.segments[childId];  // 如果 childId 是线段
    if (!seg) continue;                   // 其他类型（点/圆/关系）直接跳过

    const length = computeSegmentLength(seg, scene.points);

    edges.push({
      segmentId: seg.id,
      startPointId: seg.startPointId,
      endPointId: seg.endPointId,
      length,
    });
  }

  return edges;
}
```

#### 3.5.3 组合图形属性计算

```ts
export interface CompositeProperties {
  edges: CompositeEdgeProperties[]; // 边集
  perimeter: number;                // 周长
  area: number;                     // 面积
}

export function computeCompositeProperties(
  composite: CompositeShape,
  scene: GeometryScene
): CompositeProperties {
  // 1. 先根据 children 中的线段构造边集
  const edges = buildCompositeEdges(composite, scene);

  // 2. 周长 = 所有边长之和
  const perimeter = edges.reduce((sum, e) => sum + e.length, 0);

  // 3. 构造顶点列表：这里使用每条边的 startPointId
  const vertices: Vec2Like[] = [];
  for (const edge of edges) {
    const p = scene.points[edge.startPointId];
    if (!p) continue;
    vertices.push(p);
  }

  // 4. 使用 shoelace 公式计算多边形面积
  const area = computePolygonArea(vertices);

  return {
    edges,
    perimeter,
    area,
  };
}
```

同时提供 `computeCompositePropertiesById(scene, compositeId)` 便捷版本。

**设计决策：**

* 在当前 `CompositeShape` 结构下，选择“把 children 视作边界线段序列”的约定，是一种代价最小但可测试的落地方案；
* 通过 `CompositeEdgeProperties` 显式暴露每条边对应哪条线段，以及端点 ID，便于 FR7 在属性面板中展示“边长列表”；
* 各种更复杂的组合模板（如“矩形模板额外标记平行边对”等），可以在未来在 `composite.ts` 中封装更高层的 helper，再调用这些基础函数。

---

## 4. `tests/properties.spec.ts` 测试设计

为保证 FR5 的数学正确性和可维护性，新增了 `tests/properties.spec.ts`，覆盖以下场景：

1. **点属性（FR5.1）**

   * 使用 `createPoint({ xExpr: '3.5', yExpr: '-2' })`；
   * 验证 `computePointProperties` 返回的 `x/y` 与表达式求值一致。

2. **距离工具函数**

   * 使用经典的 3-4-5 三角形点对 `(0,0)` 和 `(3,4)`；
   * 验证 `distanceBetween` ≈ 5。

3. **线段属性（FR5.2）**

   * 水平线段：`(0,0) -> (5,0)`

     * 长度≈5，角度 0 rad / 0°；
   * 垂直线段：`(0,0) -> (0,2)`

     * 长度≈2，角度 π/2 rad / 90°。

4. **圆属性（FR5.3）**

   * 通过 `createCircle({ centerPointId: 'p_center', radiusExpr: '2' })` 创建圆；
   * 验证半径 2，周长 `2πr`，面积 `πr²`；
   * 额外构造了一个“强行 radius 为负数”的 circle，验证 `computeCircleProperties` 会自动取绝对值，输出合理的周长和面积。

5. **多边形面积工具函数**

   * 使用 3-4-5 直角三角形三点 `(0,0), (3,0), (3,4)`；
   * 验证 `computePolygonArea` ≈ 6。

6. **组合图形属性（FR5.4）**

   * 在 scene 中创建：

     * 三个点：A(0,0)，B(3,0)，C(3,4)；
     * 三条线段：AB、BC、CA；
     * 一个组合图形 `triangle`，其 `children` 为 `[AB, BC, CA]`；
   * 验证：

     * `edges.length === 3`；
     * 边长集合排序后为 `3, 4, 5`；
     * 周长 ≈ 12；
     * 面积 ≈ 6。

所有测试都使用 `almostEqual` 进行浮点比较，避免精度误差导致测试不稳定。

---

## 5. 当前完成度与 FR10 对应关系

### 5.1 FR5 完成度

根据需求文档中的 FR5 描述，目前已完成内容如下：

* ✅ **FR5.1 点**

  * 已实现 `computePointProperties` / `computePointPropertiesById`，统一暴露点的数值坐标；
  * 覆盖测试：确认返回值与表达式求值结果一致。

* ✅ **FR5.2 线段**

  * 已实现 `computeSegmentProperties` / `computeSegmentPropertiesById`，提供线段长度和与 X 轴夹角；
  * 覆盖测试：水平线段、垂直线段的长度与角度均符合预期。

* ✅ **FR5.3 圆**

  * 已实现 `computeCircleProperties` / `computeCirclePropertiesById`，提供半径、周长、面积；
  * 覆盖测试：数值半径与表达式求值一致；负半径在属性层自动取绝对值。

* ✅ **FR5.4 组合图形**

  * 已实现 `buildCompositeEdges` + `computeCompositeProperties` / `computeCompositePropertiesById`，基于 children 中线段序列构造边集、周长、面积；
  * 覆盖测试：以 3-4-5 三角形为基础，验证边长、周长、面积。

* ✅ Vitest 测试全绿通过，说明核心数学逻辑在当前约定下行为稳定。

### 5.2 与 FR10 的关系

本 dev-log 即对应 FR10 中“针对 FR5 的开发记录”：

* 说明了需求分析与目标边界；
* 描述了与前置 FR（FR1/FR2）以及后续 FR（FR6/FR7）的衔接关系；
* 附带主要代码片段与单元测试策略；
* 指出了当前组合图形实现的约定和未来可扩展方向。

---

## 6. 与后续 FR 的衔接

完成 FR5 后，几何属性系统为后续多个功能提供了“稳定的数值基础”：

1. **FR6 – 几何关系检测（Deterministic Relations）**

   * 相等长度 / 比例关系：基于 `computeSegmentProperties` 的 `length`；
   * 垂直 / 平行：基于线段夹角差（angleRad / angleDeg）；
   * 组合图形的“等周长、等面积”等高级关系，也可以直接复用 FR5 输出。

2. **FR7 – UI 属性面板（Tailwind + 响应式）**

   * 属性面板可以在选中点 / 线段 / 圆 / 组合图形时，调用对应的 `computeXXXPropertiesById`，展示数值；
   * UI 层可自行决定数值格式（几位小数、是否显示度数和弧度等），FR5 只提供原始数值。

3. **FR8 – AI 推理模块**

   * 在导出场景时，除了图元与关系外，可以附带 FR5 的属性结果，让 AI 拥有“可验证的数值上下文”，提高推理稳定性；
   * 比如：线段长度、组合图形面积可以作为“已知量”输入给模型。

---

## 7. 命名与文件组织建议

* 建议文件命名：
  `docs/dev-log/2025-12-17-computed-properties-fr5.md`（当前这份文档）

* 对应任务文档 `tasks-v2.md` 中，建议将 FR5 下的三项打勾：

  * `[x] 实现各个基元的属性计算功能，如长度、角度、半径等`
  * `[x] 测试：验证计算结果的准确性`
  * `[x] 开发记录：开发属性计算模块`

至此，FR5 可以视为在 core 层“冻结”，后续若要扩展更多属性（例如点的极坐标、线段斜率、圆心角等），可以在 `properties.ts` 上继续迭代，并同步更新对应测试与 dev-log。

---