# Dev Log – Core Geometry & Expression（FR1 & FR2）

> 日期：2025-12-15  
> 项目：Visualized Geometry v2  
> 作者：fufuproxy + ChatGPT（GPT-5.1 Thinking）

---

## 0. 协作方式与提示词说明

本次从 1.0 残余代码迁移到 v2 的“几何内核重构”，由我（fufuproxy）和 ChatGPT 以结对编程的方式完成。

- 我负责：
  - 编写和逐步迭代提示词（prompt），约定：
    - 所有功能对应需求文档中的 FR1–FR10；
    - 使用 **TypeScript + Vitest**；
    - 源码放在 `src/core/**`，测试放在 `tests/**`；
    - 尽量采用 **TDD**：先写 spec，再补实现／重构旧代码；
  - 粘贴现有 1.0 残余代码、测试报错、目录结构等信息；
  - 在本地实际创建 / 修改文件、运行测试、确认通过。
- ChatGPT 负责：
  - 基于提示词给出 API 设计和重构方案；
  - 产出具体实现（TypeScript）和 Vitest 测试用例；
  - 帮我一步一步从红测试变成绿测试，并整理本 dev-log。

本 dev-log 是对 **FR1（几何基元数据模型）** 与 **FR2（表达式解析）** 当前完成进度的记录，也是 FR10（开发记录）的组成部分，用于证明这些功能是我在和 ChatGPT 协作下完成的。

---

## 1. 当前功能完成概览

### 对应 `tasks-v2.md` 可勾选项

- ✅ **FR1：几何基元数据模型**
  - FR1.1 Point 基元（点）
  - FR1.2 Segment 基元（线段）
  - FR1.3 Circle 基元（圆）
  - FR1.4 Relation 基元（几何关系）
  - FR1.5 CompositeShape 组合图形
- ✅ **FR2：表达式解析（Expression Parsing）**
- ✅ **FR10（部分）：为 FR1 + FR2 编写开发记录（即本文件）**

尚未开始 / 未完成的功能（只做了框架或还没实现）：

- FR3–FR9（Canvas、交互、属性计算、AI 推理、存储）
- FR10 对 FR3–FR9 的开发记录

---

## 2. 统一几何类型中心：`src/core/geometry/types.ts`

### 2.1 需求与问题

1.0 残余代码中存在多套类型定义（例如旧的 `geometry-types.ts`、`types.ts` 等），字段命名也不统一（`p1/p2`、`center/radiusValue` 等），导致：

- 不同模块之间类型不兼容；
- 运行时依赖 `PrimitiveType` 枚举，常出现 `Cannot read properties of undefined (reading 'Point')` 之类错误；
- 很难在其上扩展新功能（关系、组合图形等）。

### 2.2 设计决策

- 使用 **string literal union** 作为图元类型，而非 runtime enum：
  export type PrimitiveType =
    | 'point'
    | 'segment'
    | 'circle'
    | 'relation'
    | 'composite';


* 所有图元共用 `BasePrimitive`：

  ```ts
  export type GeometryId = string;

  export interface BasePrimitive {
    id: GeometryId;
    label?: string;
    type: PrimitiveType;
  }
  ```
* 各基元结构统一定义在同一文件中：

  * `PointPrimitive`
  * `SegmentPrimitive`
  * `CirclePrimitive`
  * `RelationPrimitive`
  * `CompositeShape`
* 为兼容 1.0 残余代码，保留一套别名：

  ```ts
  export type Point = PointPrimitive;
  export type Segment = SegmentPrimitive;
  export type Circle = CirclePrimitive;
  export type Relation = RelationPrimitive;
  export type Composite = CompositeShape;
  export type PointId = GeometryId;
  // ... 等 Id 别名
  ```

### 2.3 效果

* 运行时不再依赖 `PrimitiveType.Segment` 这种枚举用法，彻底避免相关导入错误。
* 之后的 `point.ts / segment.ts / circle.ts / composite.ts / relation.ts` 都只需要 `import type {...} from './types'`，类型清晰、运行时代码干净。

---

## 3. FR2 – 表达式解析：`src/core/expression/expression.ts` & `tests/expression.spec.ts`

> 对应 `tasks-v2.md`：**FR2 三个子任务全部完成 ✅**

### 3.1 需求概述

* 支持基础数学运算、常数 `pi/e`、常见函数（如 `sqrt` 等）。
* 支持变量上下文（如 `a + 2*b`，由调用方提供 `{ a, b }`）。
* 非法表达式要抛出统一的 `ExpressionError`，用于 UI 友好提示。
* 作为 Point / Circle 等基元的数学基础。

### 3.2 主要 API

* `parseExpression(src: string): ParsedExpression`
* `ParsedExpression#evaluate(ctx?: EvalContext): number`
* `ExpressionError`：封装错误信息与原始表达式。

### 3.3 测试覆盖

在 `tests/expression.spec.ts` 中验证：

* 正常表达式解析与求值（四则运算、`sqrt` 等）。
* 带变量表达式在不同上下文下的结果。
* 非法表达式抛出 `ExpressionError`，并包含原始表达式信息。
* 基本安全性：禁止 `eval`、`alert` 等危险标识符。

### 3.4 与 1.0 的差异

* 错误从普通 `Error` 统一收敛到 `ExpressionError`。
* 不再零散地在几何模块里手工 `eval` / `try-catch`，而是统一通过表达式引擎。

---

## 4. FR1.1 – Point 基元：`src/core/geometry/point.ts` & `tests/point.spec.ts`

> 对应 `tasks-v2.md`：**FR1.1 三个子任务全部完成 ✅**

### 4.1 需求概述

* 支持使用代数表达式定义点坐标 `(x, y)`。
* 存储：

  * 原始表达式 `xExpr/yExpr`
  * 解析后的表达式对象 `xEval/yEval`
  * 当前上下文下求得的数值坐标 `x/y`
* 支持可选 `id/label`，未提供时自动生成 id。
* 支持在上下文变化时重新求值坐标。

### 4.2 关键接口

```ts
export interface PointInit {
  id?: GeometryId;
  label?: string;
  xExpr: string;
  yExpr: string;
}

export function createPoint(init: PointInit, ctx?: EvalContext): PointPrimitive;

export function updatePointCoordinates(
  point: PointPrimitive,
  ctx?: EvalContext,
): PointPrimitive;
```

* `createPoint`：

  * 解析 `xExpr/yExpr` → `xEval/yEval`
  * `evaluate` 得到 `x/y`
  * `id` 未传则自动生成前缀 `pt_` 的 ID
* `updatePointCoordinates`：

  * 复用原有 `xEval/yEval` 在新的 `ctx` 下求值
  * 返回新的 `PointPrimitive`（不可变更新）

### 4.3 测试要点

`tests/point.spec.ts`：

* 纯数字坐标与表达式坐标（例如 `'1+2'`、`'sqrt(4)'`）。
* 依赖上下文变量的坐标（`{ xExpr: 'a', yExpr: 'b*2' }`）。
* 自定义 `id/label` 透传。
* 无效表达式抛 `ExpressionError`。
* 上下文变化下 `updatePointCoordinates` 正确更新坐标。
* 上下文导致除零返回 `Infinity` 的情况：目前实现允许 `1 / 0 → Infinity`，测试中也明确记录了这一行为。

---

## 5. FR1.2 – Segment 基元：`src/core/geometry/segment.ts` & `tests/segment.spec.ts`

> 对应 `tasks-v2.md`：**FR1.2 三个子任务全部完成 ✅**

### 5.1 需求概述

* 线段由两个端点的 ID 唯一决定。
* 不允许起点和终点是同一个点。
* 可以基于现有点坐标计算线段长度。

### 5.2 接口设计

```ts
export interface SegmentInit {
  id?: GeometryId;
  label?: string;
  startPointId: GeometryId;
  endPointId: GeometryId;
}

export function createSegment(init: SegmentInit): SegmentPrimitive;

export function computeSegmentLength(
  segment: SegmentPrimitive,
  points: Record<GeometryId, PointPrimitive>,
): number;
```

* `createSegment`：

  * `startPointId === endPointId` 时抛：`线段的两个端点不能为同一个点。`
  * 自动生成 `seg_` 前缀 ID。
* `computeSegmentLength`：

  * 从 `points` 映射中取两端点坐标；
  * 有任意端点缺失时抛：`计算线段长度时找不到对应的端点。`
  * 使用 `Math.hypot(dx, dy)` 计算长度。

### 5.3 测试要点

* 创建正常线段（不同端点），字段匹配。
* 创建端点相同的线段时抛出对应错误。
* 使用 3–4–5 三角形验证长度为 5。
* point map 缺失端点时报错。
* 自动生成 `seg_` 前缀 ID 与自定义 ID 的保留。

---

## 6. FR1.3 – Circle 基元：`src/core/geometry/circle.ts` & `tests/circle.spec.ts`

> 对应 `tasks-v2.md`：**FR1.3 三个子任务全部完成 ✅**

### 6.1 需求概述

* 圆由圆心点 ID 和半径表达式定义。
* 半径为表达式求值结果，必须为正数。
* 支持在参数上下文变化时重新评估半径。

### 6.2 接口设计

```ts
export interface CircleInit {
  id?: CircleId;
  label?: string;
  centerPointId: GeometryId;
  radiusExpr: string;
}

export function createCircle(init: CircleInit, ctx?: EvalContext): Circle;

export function reevaluateCircle(circle: Circle, ctx?: EvalContext): Circle;
```

* `createCircle`：

  * 使用表达式引擎解析 `radiusExpr` → `radiusEval`；
  * 求值得到 `radius`，若 `radius <= 0`，抛 `圆的半径必须为正数。`
  * 自动生成 `cir_` 前缀 ID。
* `reevaluateCircle`：

  * 重新解析并计算 `radius`，同样约束 `radius > 0`。

### 6.3 测试要点

* 基本创建：`type === 'circle'`，正确保存 `centerPointId`、`radiusExpr`、`radius`。
* 自定义 ID 保留。
* 表达式 `3 + 4` → `radius === 7`。
* 半径为 0 或负数时抛 `圆的半径必须为正数。`

---

## 7. FR1.4 – Relation 基元：`src/core/geometry/relation.ts` & `tests/relation.spec.ts`

> 对应 `tasks-v2.md`：**FR1.4 三个子任务全部完成 ✅**

### 7.1 需求概述

* 支持描述几何对象之间的关系（平行、垂直、等长、共线、同心、相切等）。
* 支持将多个实体（线段、点或圆）作为关系参与者。
* `entityIds` 不能为空。

### 7.2 接口设计

```ts
export interface RelationInit {
  id?: RelationId;
  label?: string;
  relationType: RelationType;
  entityIds: GeometryId[];
}

export function createRelation(init: RelationInit): Relation;
```

* `RelationType` 为字符串联合：
  `'parallel' | 'perpendicular' | 'equal_length' | 'collinear' | 'concentric' | 'tangent'`
* `createRelation`：

  * `entityIds` 为空或未传时，抛：`关系的参与实体列表不能为空。`
  * 自动生成 `rel_` 前缀 ID，保留 `label` 和自定义 ID。

### 7.3 测试要点

* 创建平行关系：`type === 'relation'`，`relationType === 'parallel'`，`entityIds` 正确。
* 自定义 ID 保留。
* `entityIds: []` 或完全未传 `entityIds` 时，抛出预期错误。

---

## 8. FR1.5 – CompositeShape 组合图形：`src/core/geometry/composite.ts` & `tests/composite.spec.ts`

> 对应 `tasks-v2.md`：**FR1.5 三个子任务全部完成 ✅**

### 8.1 需求概述

* 组合图形是多个几何基元的集合，可用于表达常见结构（例如“三点 + 两线段 = 三角形”）。
* 内部表示只关心子实体的 ID 列表，以及可选模板标识。

### 8.2 接口设计

```ts
export interface CompositeInit {
  id?: CompositeId;
  label?: string;
  children: GeometryId[];
  templateKey?: string;
}

export function createComposite(init: CompositeInit): CompositeShape;
```

* `children` 必须存在且非空，否则抛：`组合图形的子实体列表不能为空。`
* `templateKey` 可选，用于标记结构类型，例如 `right_triangle`。
* 自动生成 `cmp_` 前缀 ID，保留自定义 ID 与标签。

### 8.3 测试要点

* 创建组合图形：`type === 'composite'`，`children` 列表和 `templateKey` 正确。
* 自定义 ID 保留。
* `children: []` 或未传 `children` 时，抛出预期错误。

---

## 9. FR10 – 针对 FR1 + FR2 的开发记录

> 对应 `tasks-v2.md`：
>
> * ✅ 为 FR1 编写详细开发记录
> * ✅ 为 FR2 编写详细开发记录
> * ⏳ FR3–FR9 的 dev-log 等功能实现后再补

本文件 `dev-log/2025-12-15-core-geometry-fr1-fr2.md` 即为：

* FR1（Point / Segment / Circle / Relation / Composite）完成后的集中开发记录；
* FR2（表达式解析）完成后的开发记录；
* 记录了我与 ChatGPT 的协作方式、提示词约定以及从 1.0 残余到 v2 统一内核的关键决策。

---

## 10. 下一步计划（展望 FR3–FR5）

短期内的下一步：

1. **将几何内核接入 store 层**

   * 在 `src/stores/geometry.ts` 中统一使用新的 `*Primitive` 类型；
   * 提供“创建 / 更新 / 删除几何对象”的集中入口，为 Canvas 渲染和交互做准备。
2. **FR3：Canvas 绘制**

   * 基于当前 primitives 设计 `drawPoint/drawSegment/drawCircle/...`；
   * 先实现纯渲染，不考虑交互。
3. **FR4：交互**

   * 使用 store + Canvas 实现点创建、拖拽移动；
   * 用现有表达式与关系结构为后续几何约束铺路。
4. **FR5：属性计算**

   * 在现有 `computeSegmentLength` 的基础上扩展角度、面积等计算接口。

这些后续工作完成后，将分别追加新的 dev-log 文件，并在 `tasks-v2.md` 中同步勾选对应 FR。

```

---