// src/core/geometry/relation-detect.ts

import type {
  GeometryId,
  GeometryScene,
  PointPrimitive,
  SegmentPrimitive,
} from "./types";
import { distanceBetween, type Vec2Like } from "./properties";

/** FR6 中要检测的确定性关系类型 */
export type DeterministicRelationKind =
  | "parallel"
  | "perpendicular"
  | "equal_length"
  | "collinear"
  | "concurrent";

/**
 * 核心检测结果结构：不包含 id/label，只描述“检测到了什么关系，涉及哪些实体”。
 */
export type BasicRelation =
  | {
      kind: "parallel";
      segmentIds: [GeometryId, GeometryId];
    }
  | {
      kind: "perpendicular";
      segmentIds: [GeometryId, GeometryId];
    }
  | {
      kind: "equal_length";
      segmentIds: [GeometryId, GeometryId];
    }
  | {
      kind: "collinear";
      pointIds: [GeometryId, GeometryId, GeometryId];
    }
  | {
      kind: "concurrent";
      segmentIds: [GeometryId, GeometryId, GeometryId];
    };

/**
 * 检测用的数值阈值配置
 */
export interface RelationDetectionOptions {
  /** 平行/垂直判断：向量叉积 / 点积归一化后的容差 */
  epsAngle?: number;
  /** 相等长度判断：绝对误差 */
  epsLength?: number;
  /** 共线判断：面积（shoelace 的 area）绝对误差 */
  epsArea?: number;
  /** 共点判断：两个交点之间的最大距离 */
  epsIntersection?: number;
  /** 认为线段“有效”的最小长度，小于该值不参与角度相关判断 */
  minSegmentLength?: number;
}

/** 默认阈值，适合一般教学/可视化场景 */
const DEFAULT_OPTIONS: Required<RelationDetectionOptions> = {
  epsAngle: 1e-6,
  epsLength: 1e-6,
  epsArea: 1e-6,
  epsIntersection: 1e-6,
  minSegmentLength: 1e-8,
};

/* ========== 向量工具函数 ========== */

function dot(a: Vec2Like, b: Vec2Like): number {
  return a.x * b.x + a.y * b.y;
}

function cross(a: Vec2Like, b: Vec2Like): number {
  return a.x * b.y - a.y * b.x;
}

function vecFromPoints(a: PointPrimitive, b: PointPrimitive): Vec2Like {
  return { x: b.x - a.x, y: b.y - a.y };
}

/* ========== 关系去重 key ========== */

function makeSortedIdKey(ids: GeometryId[]): string {
  return [...ids].sort().join(",");
}

/** 生成 BasicRelation 的唯一性 key，用于 Map 去重 */
export function basicRelationKey(rel: BasicRelation): string {
  switch (rel.kind) {
    case "parallel":
    case "perpendicular":
    case "equal_length":
      return `${rel.kind}|${makeSortedIdKey(rel.segmentIds)}`;
    case "collinear":
      return `${rel.kind}|${makeSortedIdKey(rel.pointIds)}`;
    case "concurrent":
      return `${rel.kind}|${makeSortedIdKey(rel.segmentIds)}`;
  }
}

/* ========== 线段两两关系：平行 / 垂直 / 等长 ========== */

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

      // 平行：叉积很小（归一化）
      const crossVal = cross(v1, v2);
      const relCross = Math.abs(crossVal) / normProd;
      if (relCross <= opts.epsAngle) {
        const rel: BasicRelation = {
          kind: "parallel",
          segmentIds: [s1.id, s2.id],
        };
        out.set(basicRelationKey(rel), rel);
      }

      // 垂直：点积很小（归一化）
      const dotVal = dot(v1, v2);
      const relDot = Math.abs(dotVal) / normProd;
      if (relDot <= opts.epsAngle) {
        const rel: BasicRelation = {
          kind: "perpendicular",
          segmentIds: [s1.id, s2.id],
        };
        out.set(basicRelationKey(rel), rel);
      }

      // 等长：长度差在容差内
      if (Math.abs(len1 - len2) <= opts.epsLength) {
        const rel: BasicRelation = {
          kind: "equal_length",
          segmentIds: [s1.id, s2.id],
        };
        out.set(basicRelationKey(rel), rel);
      }
    }
  }
}

/* ========== 三点共线 ========== */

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
        const area2 = cross(ab, ac); // 面积的 2 倍（带符号）

        // 面积 = |area2| / 2 <= epsArea
        if (Math.abs(area2) <= opts.epsArea * 2) {
          const rel: BasicRelation = {
            kind: "collinear",
            pointIds: [a.id, b.id, c.id],
          };
          out.set(basicRelationKey(rel), rel);
        }
      }
    }
  }
}

/* ========== 三线段共点（交点相同） ========== */

/**
 * 求两条线段的交点（若存在且在线段范围内），否则返回 null。
 */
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

  // 限制交点在两条线段的 [0,1] 区间内（允许一点点误差）
  if (t < -opts.epsAngle || t > 1 + opts.epsAngle) return null;
  if (u < -opts.epsAngle || u > 1 + opts.epsAngle) return null;

  return {
    x: p.x + t * r.x,
    y: p.y + t * r.y,
  };
}

/**
 * 检测三线段共点：
 * - 对每个三元组 (s1, s2, s3)
 *   - 求 s1∩s2 = P12
 *   - 求 s1∩s3 = P13
 *   - 若两者都存在，且 |P12 - P13| <= epsIntersection，则认为三者共点
 */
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
            kind: "concurrent",
            segmentIds: [s1.id, s2.id, s3.id],
          };
          out.set(basicRelationKey(rel), rel);
        }
      }
    }
  }
}

/* ========== 对外主入口：FR6 自动检测所有确定性关系 ========== */

export function detectDeterministicRelations(
  scene: GeometryScene,
  options?: RelationDetectionOptions
): BasicRelation[] {
  const opts: Required<RelationDetectionOptions> = {
    ...DEFAULT_OPTIONS,
    ...(options ?? {}),
  };

  const resultMap = new Map<string, BasicRelation>();

  // 1) 线段两两：平行 / 垂直 / 等长
  detectSegmentPairRelations(scene, opts, resultMap);

  // 2) 三点共线
  detectCollinearPoints(scene, opts, resultMap);

  // 3) 三线段共点
  detectConcurrentSegments(scene, opts, resultMap);

  return Array.from(resultMap.values());
}
