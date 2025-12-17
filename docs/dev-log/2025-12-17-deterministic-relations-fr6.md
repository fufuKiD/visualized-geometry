# Dev Log – Deterministic Relations（FR6）

> 日期：2025-12-17
> 项目：Visualized Geometry v2
> 作者：fufuproxy + ChatGPT（GPT-5.1 Thinking）

---

## 0. 协作方式与范围说明

本 dev-log 记录 **FR6：几何关系检测（Deterministic Relations）** 的实现过程，覆盖以下内容：

* FR6.1 线段两两关系：平行（`parallel`）、垂直（`perpendicular`）、等长（`equal_length`）
* FR6.2 三点共线：`collinear`
* FR6.3 三线段共点：`concurrent`

实现范围限定在 **core 层的确定性几何计算**：

* 不依赖 Canvas 渲染；
* 不依赖 Pinia store；
* 不依赖 AI 推理模块；
* 只依赖 FR1 / FR5 中已经建立的几何基元与数值属性（点坐标、线段长度、向量等）。

延续 FR1–FR5 的协作模式，本阶段仍由 **fufuproxy + ChatGPT** 以结对编程形式完成：

* 我（fufuproxy）负责：

  * 在项目中新增 `src/core/geometry/relation-detect.ts` 与对应测试 `tests/relations.detect.spec.ts`；
  * 在 store 中接入一个统一入口 `recomputeDeterministicRelations`，将检测结果写回 `scene.relations`；
  * 运行 Vitest，确认新增测试用例全部通过；
  * 在本地构造矩形、三点共线、三线段共点等场景，验证检测结果是否符合直观几何预期；
  * 确认 FR6 输出的关系结构适合在后续 FR7 属性面板与 FR8 AI 推理中直接复用。

* ChatGPT 负责：

  * 从“core 纯函数”的角度设计 FR6 的整体检测 API 与 `BasicRelation` 结构；
  * 结合 FR5 的属性计算结果，确定平行 / 垂直 / 等长 / 共线 / 共点的数值判断策略与阈值；
  * 编写 `relation-detect.ts` 与 `relations.detect.spec.ts` 的初版代码与注释；
  * 指导在 `geometry` store 中使用 `createRelation` 与检测结果进行 glue；
  * 整理本 dev-log 文档。

本文件同样归入 **FR10（开发记录）**，用于展示 FR6 是如何在既有架构约束下完成，以及与 FR1 / FR5 / FR7 / FR8 的协同关系。

---

## 1. FR6 的目标与边界

### 1.1 目标

FR6 的总体目标是为 **core 几何层** 提供一套稳定的“确定性几何关系检测工具集”，满足：

* 能根据当前 `GeometryScene` 中点和线段的数值信息，自动识别平行、垂直、等长、共线、共点等几何关系；
* 所有检测函数都是 **纯函数（pure function）**，只依赖输入 `scene` 和基础 `Math`，可单独测试；
* 检测结果使用独立的 `BasicRelation` 类型描述，与 `RelationPrimitive` 解耦，便于 store 层按需写回；
* 为 FR7 的“关系展示”和 FR8 的“几何推理”提供统一的结构化几何关系信息。

### 1.2 明确不做的事情（本阶段边界）

当前阶段刻意**没有**做的事情包括：

* 不在 UI 中展示这些关系（展示由 FR7 统一实现，例如在属性面板或侧栏中列出关系）；
* 不在 core 层直接创建或修改 `RelationPrimitive`，只返回 `BasicRelation[]` 交由 store 层处理；
* 不处理“模糊关系”或“概率关系”（例如 AI 推理出的猜测），只处理可从数值直接判定的确定性关系；
* 不引入复杂的符号几何推理（如证明、构造等），只做数值几何层面的布尔判断；
* 不在本阶段处理圆相关关系（如同心、相切），这些可以在后续迭代中基于 FR5 的圆属性扩展。

---

## 2. 核心结构与文件

本次 FR6 新增了一个核心文件和一个测试文件，并对类型与 store 做了小幅扩展：

```text
src/
  core/
    geometry/
      relation.ts         // FR1：RelationPrimitive & createRelation（既有）
      relation-detect.ts  // FR6：几何关系检测核心模块（纯函数，本次新增）
tests/
  relation.spec.ts           // FR1：RelationPrimitive 测试（既有）
  relations.detect.spec.ts   // FR6：关系检测的 Vitest 用例（本次新增）
```

其中：

* `relation.ts`：保持原有职责，负责 RelationPrimitive 的创建与基础验证，不做几何运算；
* `relation-detect.ts`：以 `GeometryScene` 中的点 / 线段为输入，输出 `BasicRelation[]`；
* `relations.detect.spec.ts`：构造矩形、共线点集和三线段共点场景，验证 FR6 的检测逻辑。

在类型层面，还对 `RelationType` 做了小扩展，引入 `concurrent` 用于表达“三线段共点”。

---

## 3. `src/core/geometry/relation-detect.ts` 设计细节

### 3.1 基础类型与阈值配置

FR6 在 core 层引入了一个 `BasicRelation` 类型，用于描述“检测出来的几何关系”：

```ts
export type DeterministicRelationKind =
  | 'parallel'
  | 'perpendicular'
  | 'equal_length'
  | 'collinear'
  | 'concurrent';

export type BasicRelation =
  | { kind: 'parallel';      segmentIds: [GeometryId, GeometryId]; }
  | { kind: 'perpendicular'; segmentIds: [GeometryId, GeometryId]; }
  | { kind: 'equal_length';  segmentIds: [GeometryId, GeometryId]; }
  | { kind: 'collinear';     pointIds:   [GeometryId, GeometryId, GeometryId]; }
  | { kind: 'concurrent';    segmentIds: [GeometryId, GeometryId, GeometryId]; };
```

> 注意：这里刻意不用 `Relation`，而是用 `BasicRelation`，避免 core 层与 `createRelation` 的实现细节耦合。

为保证数值稳定性，引入可配置的检测阈值：

```ts
export interface RelationDetectionOptions {
  epsAngle?: number;        // 平行/垂直判断：角度相关容差（基于归一化叉积/点积）
  epsLength?: number;       // 相等长度：长度差的绝对容差
  epsArea?: number;         // 共线：面积绝对容差
  epsIntersection?: number; // 共点：两个交点间最大允许距离
  minSegmentLength?: number;// 参与角度判断的最小线段长度
}

const DEFAULT_OPTIONS: Required<RelationDetectionOptions> = {
  epsAngle: 1e-6,
  epsLength: 1e-6,
  epsArea: 1e-6,
  epsIntersection: 1e-6,
  minSegmentLength: 1e-8,
};
```

检测入口函数 `detectDeterministicRelations` 会把用户传入的 `options` 与默认值合并后再使用，保证调用端可以调整精度而不破坏整体行为。

---

### 3.2 向量工具函数与关系去重

FR6 复用了 FR5 中的 `distanceBetween` 和 `Vec2Like`，并增加了几个 vector 工具函数：

```ts
function dot(a: Vec2Like, b: Vec2Like): number {
  return a.x * b.x + a.y * b.y;
}

function cross(a: Vec2Like, b: Vec2Like): number {
  return a.x * b.y - a.y * b.x;
}

function vecFromPoints(a: PointPrimitive, b: PointPrimitive): Vec2Like {
  return { x: b.x - a.x, y: b.y - a.y };
}
```

为避免遍历过程中重复生成同一关系，我们对 ID 列表排序后生成一个稳定 key，用于 `Map` 去重：

```ts
function makeSortedIdKey(ids: GeometryId[]): string {
  return [...ids].sort().join(',');
}

/** 为 BasicRelation 生成唯一 key，用于 Map 去重 */
export function basicRelationKey(rel: BasicRelation): string {
  switch (rel.kind) {
    case 'parallel':
    case 'perpendicular':
    case 'equal_length':
      return `${rel.kind}|${makeSortedIdKey(rel.segmentIds)}`;
    case 'collinear':
      return `${rel.kind}|${makeSortedIdKey(rel.pointIds)}`;
    case 'concurrent':
      return `${rel.kind}|${makeSortedIdKey(rel.segmentIds)}`;
  }
}
```

这样一来，同一组线段/点的关系，在不同遍历顺序下只会出现一次。

---

### 3.3 FR6.1 线段两两关系：平行 / 垂直 / 等长

线段两两关系由 `detectSegmentPairRelations(scene, opts, out)` 完成：

```ts
function detectSegmentPairRelations(
  scene: GeometryScene,
  opts: Required<RelationDetectionOptions>,
  out: Map<string, BasicRelation>
): void {
  const segments = Object.values(scene.segments);
  const points = scene.points;
  const n = segments.length;
  if (n < 2) return;

  for (let i = 0; i < n; i++) {
    const s1 = segments[i];
    const p1a = points[s1.startPointId];
    const p1b = points[s1.endPointId];
    if (!p1a || !p1b) continue;

    const v1 = vecFromPoints(p1a, p1b);
    const len1 = distanceBetween(p1a, p1b);
    if (len1 < opts.minSegmentLength) continue;

    for (let j = i + 1; j < n; j++) {
      const s2 = segments[j];
      const p2a = points[s2.startPointId];
      const p2b = points[s2.endPointId];
      if (!p2a || !p2b) continue;

      const v2 = vecFromPoints(p2a, p2b);
      const len2 = distanceBetween(p2a, p2b);
      if (len2 < opts.minSegmentLength) continue;

      const normProd = len1 * len2;
      if (normProd <= 0) continue;

      // 平行：归一化叉积接近 0
      const crossVal = cross(v1, v2);
      const relCross = Math.abs(crossVal) / normProd;
      if (relCross <= opts.epsAngle) {
        const rel: BasicRelation = {
          kind: 'parallel',
          segmentIds: [s1.id, s2.id],
        };
        out.set(basicRelationKey(rel), rel);
      }

      // 垂直：归一化点积接近 0
      const dotVal = dot(v1, v2);
      const relDot = Math.abs(dotVal) / normProd;
      if (relDot <= opts.epsAngle) {
        const rel: BasicRelation = {
          kind: 'perpendicular',
          segmentIds: [s1.id, s2.id],
        };
        out.set(basicRelationKey(rel), rel);
      }

      // 等长：长度差在容差内
      if (Math.abs(len1 - len2) <= opts.epsLength) {
        const rel: BasicRelation = {
          kind: 'equal_length',
          segmentIds: [s1.id, s2.id],
        };
        out.set(basicRelationKey(rel), rel);
      }
    }
  }
}
```

**设计决策：**

* 平行/垂直使用向量叉积/点积的归一化形式，避免受长度缩放影响；
* 线段长度过短（小于 `minSegmentLength`）时不参与角度判断，避免数值噪声；
* `equal_length` 使用绝对误差，未来如需要可扩展为相对误差配置。

---

### 3.4 FR6.2 三点共线：collinear

三点共线由 `detectCollinearPoints(scene, opts, out)` 完成：

```ts
function detectCollinearPoints(
  scene: GeometryScene,
  opts: Required<RelationDetectionOptions>,
  out: Map<string, BasicRelation>
): void {
  const pts = Object.values(scene.points);
  const n = pts.length;
  if (n < 3) return;

  for (let i = 0; i < n; i++) {
    const a = pts[i];
    for (let j = i + 1; j < n; j++) {
      const b = pts[j];
      for (let k = j + 1; k < n; k++) {
        const c = pts[k];

        const ab = vecFromPoints(a, b);
        const ac = vecFromPoints(a, c);
        const area2 = cross(ab, ac); // 面积的两倍（带符号）

        // 面积 = |area2| / 2 <= epsArea
        if (Math.abs(area2) <= opts.epsArea * 2) {
          const rel: BasicRelation = {
            kind: 'collinear',
            pointIds: [a.id, b.id, c.id],
          };
          out.set(basicRelationKey(rel), rel);
        }
      }
    }
  }
}
```

**设计决策：**

* 直接复用与 shoelace 类似的叉积思路，`area2 = ab × ac` 的绝对值与面积成正比；
* 通过 `epsArea` 控制“多大面积被视作共线”，避免浮点误差；
* 每个三元组只产生一条 `collinear` 记录，后续展示时可以按需聚合。

---

### 3.5 FR6.3 三线段共点：concurrent

三线段共点由两部分组成：

1. 线段交点计算 `segmentIntersection(s1, s2, scene, opts)`；
2. 三元组检测 `detectConcurrentSegments(scene, opts, out)`。

交点计算使用参数方程：

```ts
function segmentIntersection(
  s1: SegmentPrimitive,
  s2: SegmentPrimitive,
  scene: GeometryScene,
  opts: Required<RelationDetectionOptions>
): Vec2Like | null {
  const p = scene.points[s1.startPointId];
  const p2 = scene.points[s1.endPointId];
  const q = scene.points[s2.startPointId];
  const q2 = scene.points[s2.endPointId];

  if (!p || !p2 || !q || !q2) return null;

  const r = { x: p2.x - p.x, y: p2.y - p.y };
  const s = { x: q2.x - q.x, y: q2.y - q.y };

  const denom = cross(r, s);
  if (Math.abs(denom) <= opts.epsAngle) {
    // 平行或共线 -> 不认为有唯一交点
    return null;
  }

  const qp = { x: q.x - p.x, y: q.y - p.y };
  const t = cross(qp, s) / denom;
  const u = cross(qp, r) / denom;

  // 限制在 [0,1] 区间内（允许少量误差）
  if (t < -opts.epsAngle || t > 1 + opts.epsAngle) return null;
  if (u < -opts.epsAngle || u > 1 + opts.epsAngle) return null;

  return {
    x: p.x + t * r.x,
    y: p.y + t * r.y,
  };
}
```

在此基础上，三线段共点检测如下：

```ts
function detectConcurrentSegments(
  scene: GeometryScene,
  opts: Required<RelationDetectionOptions>,
  out: Map<string, BasicRelation>
): void {
  const segments = Object.values(scene.segments);
  const n = segments.length;
  if (n < 3) return;

  for (let i = 0; i < n; i++) {
    const s1 = segments[i];
    for (let j = i + 1; j < n; j++) {
      const s2 = segments[j];
      const p12 = segmentIntersection(s1, s2, scene, opts);
      if (!p12) continue;

      for (let k = j + 1; k < n; k++) {
        const s3 = segments[k];
        const p13 = segmentIntersection(s1, s3, scene, opts);
        if (!p13) continue;

        const dist = distanceBetween(p12, p13);
        if (dist <= opts.epsIntersection) {
          const rel: BasicRelation = {
            kind: 'concurrent',
            segmentIds: [s1.id, s2.id, s3.id],
          };
          out.set(basicRelationKey(rel), rel);
        }
      }
    }
  }
}
```

**设计决策：**

* 只考虑“线段交点”而非无限延长线的交点，更贴合教学场景对“共点”的直观理解；
* 对三元组 `(s1, s2, s3)` 采用“同一条线段与其他两条线段的交点是否重合”的策略，避免重复计算；
* 交点之间允许 `epsIntersection` 的距离误差，兼容浮点和绘制误差。

---

### 3.6 对外总入口：`detectDeterministicRelations`

综合上述三个子检测，FR6 对外提供一个统一入口：

```ts
export function detectDeterministicRelations(
  scene: GeometryScene,
  options?: RelationDetectionOptions
): BasicRelation[] {
  const opts: Required<RelationDetectionOptions> = {
    ...DEFAULT_OPTIONS,
    ...(options ?? {}),
  };

  const resultMap = new Map<string, BasicRelation>();

  // 1) 线段两两关系：parallel / perpendicular / equal_length
  detectSegmentPairRelations(scene, opts, resultMap);

  // 2) 三点共线
  detectCollinearPoints(scene, opts, resultMap);

  // 3) 三线段共点
  detectConcurrentSegments(scene, opts, resultMap);

  return Array.from(resultMap.values());
}
```

**设计决策：**

* 对调用方暴露的是一个“单函数入口”，方便在 store / UI / AI 层统一使用；
* 内部通过 `Map` 去重后返回数组，避免重复关系；
* 不直接依赖 `Relation`，保持 core 层干净、可重用。

---

## 4. `tests/relations.detect.spec.ts` 测试设计

为保证 FR6 的正确性和可维护性，新增了 `tests/relations.detect.spec.ts`，覆盖以下典型场景：

1. **矩形中的平行 / 垂直 / 等长**

   * 构造 2×1 矩形 ABCD：

     * A(0,0), B(2,0), C(2,1), D(0,1)；
     * 四条边：AB, BC, CD, DA。
   * 验证：

     * `parallel` 中至少包含：

       * (AB, CD)、(BC, DA)；
     * `perpendicular` 中至少包含：

       * (AB, BC)、(BC, CD)、(CD, DA)、(DA, AB)；
     * `equal_length` 中至少包含：

       * (AB, CD)、(BC, DA)。

2. **三点共线**

   * 三点在一条直线上：

     * P(0,0)、Q(1,1)、R(2,2)；
   * 再加一个不共线的点 S(0,1)；
   * 验证：

     * `collinear` 中存在包含 {P,Q,R} 的三元组；
     * `collinear` 中不存在“只包含 {P,Q,S}”的三元组。

3. **三线段共点**

   * 三条线段在原点 (0,0) 相交：

     * s1: 水平线段 A(-1,0) → B(1,0)；
     * s2: 竖直线段 C(0,-1) → D(0,1)；
     * s3: 对角线段 E(-1,-1) → F(1,1)。
   * 验证：

     * `concurrent` 中存在包含 {s1,s2,s3} 的三元组。

为让 TypeScript 在测试中正确收窄 `BasicRelation` 的联合类型，测试文件中引入了一个带泛型的 `filterByKind` 辅助函数：

```ts
function filterByKind<K extends BasicRelation['kind']>(
  rels: BasicRelation[],
  kind: K
): Extract<BasicRelation, { kind: K }>[] {
  return rels.filter((r) => r.kind === kind) as Extract<
    BasicRelation,
    { kind: K }
  >[];
}
```

这样：

* `filterByKind(rels, 'parallel')` 返回值类型会被推断为只包含 `segmentIds` 的分支；
* `filterByKind(rels, 'collinear')` 返回的则是只包含 `pointIds` 的分支，从而避免了类型错误。

目前 `relation.spec.ts` 与 `relations.detect.spec.ts` 均已通过 Vitest，核心检测逻辑稳定。

---

## 5. Store 层接入与 FR1 的衔接

为把 core 层的 `BasicRelation` 转换为真正的 `RelationPrimitive` 并写回场景，在 `src/stores/geometry.ts` 中新增了一个 action：

```ts
import { createRelation } from '@/core/geometry/relation';
import {
  detectDeterministicRelations,
  type BasicRelation,
} from '@/core/geometry/relation-detect';
import type { Relation } from '@/core/geometry/types';

export const useGeometryStore = defineStore('geometry', {
  // ...
  actions: {
    // ...

    // FR6：根据当前 scene 自动检测关系，刷新 scene.relations
    recomputeDeterministicRelations() {
      const basics: BasicRelation[] = detectDeterministicRelations(this.scene);
      const relations: Record<string, Relation> = {};

      for (const br of basics) {
        let entityIds: string[] = [];

        switch (br.kind) {
          case 'parallel':
          case 'perpendicular':
          case 'equal_length':
          case 'concurrent':
            entityIds = [...br.segmentIds];
            break;
          case 'collinear':
            entityIds = [...br.pointIds];
            break;
        }

        const rel = createRelation({
          relationType: br.kind, // 依赖 RelationType 已支持 'concurrent'
          entityIds,
        });

        relations[rel.id] = rel;
      }

      // 整体替换 relations，避免残留已失效关系
      this.scene.relations = relations;
    },
  },
});
```

当前策略是：每次重算时**整体替换** `scene.relations`，后续如需保留“手动添加的关系”，可以在 Relation 模型中增加 flag，再进行更精细的合并逻辑。

---

## 6. 当前完成度与 FR10 对应关系

### 6.1 FR6 完成度

根据需求文档中的 FR6 描述，目前已完成内容如下：

* ✅ **FR6.1 线段两两关系**

  * 已实现 `detectSegmentPairRelations`，支持 `parallel / perpendicular / equal_length` 的数值判定；
  * 覆盖测试：在矩形场景下，平行/垂直/等长关系均按预期被检测出来。

* ✅ **FR6.2 三点共线**

  * 已实现 `detectCollinearPoints`，使用叉积/面积判断三点共线；
  * 覆盖测试：确保共线三点被检测到，且明显不共线的三点不会被误判。

* ✅ **FR6.3 三线段共点**

  * 已实现 `segmentIntersection` + `detectConcurrentSegments`，基于线段交点判断三线段共点；
  * 覆盖测试：在三线段交于原点的场景下，成功检测到 `concurrent` 关系。

* ✅ **统一检测入口**

  * 已实现 `detectDeterministicRelations(scene, options?)`，联合调用各子检测并去重；
  * 可通过配置 `RelationDetectionOptions` 调整容差。

* ✅ **Store 层接入**

  * 新增 `recomputeDeterministicRelations`，使用 `createRelation` 将 `BasicRelation` 写回 `scene.relations`；
  * 当前采用整体替换策略，保持逻辑简单、状态清晰。

* ✅ Vitest 测试全绿通过，说明在典型几何场景下，FR6 的检测逻辑行为稳定可用。

### 6.2 与 FR10 的关系

本 dev-log 即对应 FR10 中“针对 FR6 的开发记录”：

* 说明了 FR6 的目标、边界以及为何只覆盖平行/垂直/等长/共线/共点五类关系；
* 描述了与 FR1 的 Relation 模型以及 FR5 的几何属性计算的衔接关系；
* 附带主要代码片段与测试策略；
* 解释了阈值配置与去重策略，便于后续维护与扩展。

---

## 7. 与后续 FR 的衔接

完成 FR6 后，几何关系检测为后续多个功能提供了“结构层面的几何事实”：

1. **FR7 – UI 属性面板与关系展示**

   * 在选中点/线段时，可以查询其参与的关系，并在属性面板或侧栏中列出：

     * 例如选中线段 L1 时，展示“与 L1 平行的线段列表”、“垂直于 L1 的线段列表”、“与 L1 等长的线段”等；
     * 选中点 P 时，展示“经过 P 的共线点组”以及“以 P 为交点的共点线段组”。

2. **FR8 – AI 几何推理模块**

   * 导出场景给模型时，除了几何基元和 FR5 的数值属性外，还可附带 FR6 的关系集合，作为高层结构先验；
   * 例如：AI 可以直接利用“AB ∥ CD, AB ⟂ BC, |AB| = |CD|”等事实进行几何证明或解题推理。

3. **未来扩展方向**

   * 在 `RelationType` 中已有 `concentric`、`tangent` 等预留类型，后续可基于 FR5 的圆属性增加对应的检测逻辑；
   * 对于多条线段共线、更多线段共点的情况，可以在现有 `collinear`/`concurrent` 三元组检测基础上做聚合与归并。

---

## 8. 命名与文件组织建议

* 建议文件命名：
  `docs/dev-log/2025-12-17-deterministic-relations-fr6.md`（当前这份文档）

* 对应任务文档 `tasks-v2.md` 中，建议将 FR6 下的任务更新为：

  * `[x] 实现线段平行 / 垂直 / 等长等几何关系的自动检测`
  * `[x] 实现三点共线与三线段共点的自动检测`
  * `[x] 在 store 中提供统一入口重算 relations`
  * `[x] 测试：验证关系检测结果的正确性`
  * `[x] 开发记录：FR6 几何关系检测模块`

至此，FR6 可以视为在 core 层与 store 层都已经“冻结”，后续如需扩展更多关系类型，可以在 `relation-detect.ts` 上继续迭代，并同步更新对应测试与 dev-log。
