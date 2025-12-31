// src/core/geometry/properties.ts

import type {
  GeometryId,
  GeometryScene,
  PointPrimitive,
  SegmentPrimitive,
  CirclePrimitive,
  CompositeShape,
} from "./types";
import { computeSegmentLength } from "./segment";

/**
 * 用于属性计算的“二维向量”最小结构：
 * 任何拥有 x / y 数值坐标的对象都可以被当作 Vec2Like 使用。
 */
export interface Vec2Like {
  x: number;
  y: number;
}

/**
 * FR5.1：点的属性结果
 * 当前需求：只需要数值坐标。
 */
export interface PointProperties {
  x: number;
  y: number;
}

/**
 * FR5.2：线段属性结果
 * - length：长度
 * - angleRad：与 X 轴夹角（弧度）
 * - angleDeg：与 X 轴夹角（角度）
 */
export interface SegmentProperties {
  length: number;
  angleRad: number;
  angleDeg: number;
}

/**
 * FR5.3：圆的属性结果
 * - radius：半径
 * - circumference：周长
 * - area：面积
 */
export interface CircleProperties {
  radius: number;
  circumference: number;
  area: number;
}

/**
 * 组合图形一条边的属性：
 * - segmentId：对应的线段 ID
 * - startPointId / endPointId：端点 ID
 * - length：边长
 */
export interface CompositeEdgeProperties {
  segmentId: GeometryId;
  startPointId: GeometryId;
  endPointId: GeometryId;
  length: number;
}

/**
 * FR5.4：组合图形属性结果
 * - edges：边集
 * - perimeter：周长
 * - area：面积（基于顶点的多边形面积）
 */
export interface CompositeProperties {
  edges: CompositeEdgeProperties[];
  perimeter: number;
  area: number;
  /** 按顺时针顺序的顶点内角集合 */
  angles: CompositeAngleProperties[];
  /** 内角计算所用的顺时针顶点序列（pointId） */
  vertexPointIds: GeometryId[];
}

/**
 * 组合图形顶点的内角属性
 */
export interface CompositeAngleProperties {
  vertexPointId: GeometryId;
  /** 顶点的“上一条边”对应的线段 ID（方向已忽略，取无向匹配） */
  prevSegmentId?: GeometryId;
  /** 顶点的“下一条边”对应的线段 ID（方向已忽略，取无向匹配） */
  nextSegmentId?: GeometryId;
  angleRad: number;
  angleDeg: number;
}

/* ================= 工具函数：基础几何计算 ================= */

/**
 * 计算两点间的欧氏距离。
 */
export function distanceBetween(a: Vec2Like, b: Vec2Like): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  return Math.hypot(dx, dy);
}

/**
 * 使用 shoelace 公式计算多边形面积。
 * 顶点需按顺时针或逆时针顺序排列。
 */
export function computePolygonArea(points: Vec2Like[]): number {
  const n = points.length;
  if (n < 3) return 0;

  let sum = 0;
  for (let i = 0; i < n; i++) {
    const p = points[i];
    const next = points[(i + 1) % n];
    sum += p.x * next.y - next.x * p.y;
  }

  return Math.abs(sum) / 2;
}

/**
 * 计算多边形的带符号面积（>0 表示逆时针，<0 表示顺时针），用于判断顶点序方向。
 */
function computeSignedPolygonArea(points: Vec2Like[]): number {
  const n = points.length;
  if (n < 3) return 0;

  let sum = 0;
  for (let i = 0; i < n; i++) {
    const p = points[i];
    const next = points[(i + 1) % n];
    sum += p.x * next.y - next.x * p.y;
  }

  return sum / 2;
}

function makeUndirectedSegmentKey(a: GeometryId, b: GeometryId): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

/* ================= FR5.1 点：数值坐标 ================= */

/**
 * FR5.1：点属性计算
 * PointPrimitive 已经包含数值坐标，直接暴露即可。
 */
export function computePointProperties(
  point: PointPrimitive
): PointProperties {
  return {
    x: point.x,
    y: point.y,
  };
}

/**
 * 便捷版本：通过 scene + pointId 计算点属性。
 */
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

/* ================= FR5.2 线段：长度与角度 ================= */

/**
 * FR5.2：线段属性计算（基于场景中的点坐标）。
 */
export function computeSegmentProperties(
  segment: SegmentPrimitive,
  scene: GeometryScene
): SegmentProperties {
  const p1 = scene.points[segment.startPointId];
  const p2 = scene.points[segment.endPointId];

  if (!p1 || !p2) {
    throw new Error(
      `computeSegmentProperties: 线段 ${segment.id} 的端点不存在。`
    );
  }

  // 长度调用已有的核心函数，保持单一来源
  const length = computeSegmentLength(segment, scene.points);

  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;

  const angleRad = Math.atan2(dy, dx);
  const angleDeg = (angleRad * 180) / Math.PI;

  return {
    length,
    angleRad,
    angleDeg,
  };
}

/**
 * 便捷版本：通过 scene + segmentId 计算线段属性。
 */
export function computeSegmentPropertiesById(
  scene: GeometryScene,
  segmentId: GeometryId
): SegmentProperties {
  const seg = scene.segments[segmentId];
  if (!seg) {
    throw new Error(
      `computeSegmentPropertiesById: 找不到线段 ${segmentId}`
    );
  }
  return computeSegmentProperties(seg, scene);
}

/* ================= FR5.3 圆：半径、周长、面积 ================= */

/**
 * FR5.3：圆的属性计算。
 * CirclePrimitive 已经包含数值半径 radius。
 */
export function computeCircleProperties(
  circle: CirclePrimitive
): CircleProperties {
  // 防御式：即使 radius 为负也取绝对值，避免出现负周长/面积
  const r = Math.abs(circle.radius);

  const circumference = 2 * Math.PI * r;
  const area = Math.PI * r * r;

  return {
    radius: r,
    circumference,
    area,
  };
}

/**
 * 便捷版本：通过 scene + circleId 计算圆属性。
 */
export function computeCirclePropertiesById(
  scene: GeometryScene,
  circleId: GeometryId
): CircleProperties {
  const c = scene.circles[circleId];
  if (!c) {
    throw new Error(
      `computeCirclePropertiesById: 找不到圆 ${circleId}`
    );
  }
  return computeCircleProperties(c);
}

/* ================= FR5.4 组合图形：边集、周长、面积 ================= */

/**
 * 从 CompositeShape 的 children 中收集边（线段），并返回边属性列表。
 *
 * 约定（当前版本简化假设）：
 * - CompositeShape.children 中如果包含线段 ID，
 *   则这些线段按 children 顺序构成一条多边形边界。
 * - 端点坐标来自 scene.points。
 *
 * 后续如果你在模板里约定了更严格的结构（例如专门存 pointIds 顺序），
 * 可以在 composite.ts 里封一层，再调这里的工具函数。
 */
export function buildCompositeEdges(
  composite: CompositeShape,
  scene: GeometryScene
): CompositeEdgeProperties[] {
  const edges: CompositeEdgeProperties[] = [];

  for (const childId of composite.children) {
    const seg = scene.segments[childId];
    if (!seg) continue;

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

/**
 * 把 CompositeShape 视作一个“通过线段围成的多边形”，计算：
 * - 边集
 * - 周长
 * - 面积（基于顶点顺序）
 *
 * 顶点顺序的获取策略：
 * - 使用每条边的 startPointId 对应的点，按 children 中线段出现的顺序收集。
 * - 这样要求：children 内的线段顺序应与多边形边界顺序一致。
 */
export function computeCompositeProperties(
  composite: CompositeShape,
  scene: GeometryScene
): CompositeProperties {
  const edges = buildCompositeEdges(composite, scene);

  // 周长：所有边长求和
  const perimeter = edges.reduce((sum, e) => sum + e.length, 0);

  // 顶点：使用每条边的起点作为顶点列表，随后按顺时针方向归一化
  const vertices = edges
    .map((edge) => {
      const p = scene.points[edge.startPointId];
      return p ? { pointId: edge.startPointId, point: p } : null;
    })
    .filter(Boolean) as { pointId: GeometryId; point: Vec2Like }[];

  const signedArea = computeSignedPolygonArea(vertices.map((v) => v.point));
  const clockwiseVertices = signedArea <= 0 ? vertices : [...vertices].reverse();

  // 面积：基于顺时针顶点列表使用 shoelace 公式（绝对值）
  const area = computePolygonArea(clockwiseVertices.map((v) => v.point));

  // 内角计算需要快速获取“无向边 → 线段 ID”的映射
  const segmentKeyMap = new Map<string, GeometryId>();
  for (const edge of edges) {
    segmentKeyMap.set(
      makeUndirectedSegmentKey(edge.startPointId, edge.endPointId),
      edge.segmentId
    );
  }

  const angles = buildCompositeAngles(clockwiseVertices, segmentKeyMap);
  const vertexPointIds = clockwiseVertices.map((v) => v.pointId);

  return {
    edges,
    perimeter,
    area,
    angles,
    vertexPointIds,
  };
}

/**
 * 便捷版本：通过 scene + compositeId 计算组合图形属性。
 */
export function computeCompositePropertiesById(
  scene: GeometryScene,
  compositeId: GeometryId
): CompositeProperties {
  const cmp = scene.composites[compositeId];
  if (!cmp) {
    throw new Error(
      `computeCompositePropertiesById: 找不到组合图形 ${compositeId}`
    );
  }
  return computeCompositeProperties(cmp, scene);
}

/**
 * 计算顺时针顶点序上的内角集合。
 */
function buildCompositeAngles(
  vertices: { pointId: GeometryId; point: Vec2Like }[],
  segmentKeyMap: Map<string, GeometryId>
): CompositeAngleProperties[] {
  const n = vertices.length;
  if (n < 3) return [];

  const angles: CompositeAngleProperties[] = [];

  for (let i = 0; i < n; i++) {
    const prev = vertices[(i - 1 + n) % n];
    const curr = vertices[i];
    const next = vertices[(i + 1) % n];

    const v1 = {
      x: prev.point.x - curr.point.x,
      y: prev.point.y - curr.point.y,
    };
    const v2 = {
      x: next.point.x - curr.point.x,
      y: next.point.y - curr.point.y,
    };

    const cross = v1.x * v2.y - v1.y * v2.x;
    const dot = v1.x * v2.x + v1.y * v2.y;

    let angleRad = Math.atan2(Math.abs(cross), dot);
    if (!Number.isFinite(angleRad)) angleRad = 0;
    const angleDeg = (angleRad * 180) / Math.PI;

    const prevKey = makeUndirectedSegmentKey(prev.pointId, curr.pointId);
    const nextKey = makeUndirectedSegmentKey(curr.pointId, next.pointId);

    angles.push({
      vertexPointId: curr.pointId,
      prevSegmentId: segmentKeyMap.get(prevKey),
      nextSegmentId: segmentKeyMap.get(nextKey),
      angleRad,
      angleDeg,
    });
  }

  return angles;
}
