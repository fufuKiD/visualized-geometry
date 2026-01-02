// src/canvas/utils/hitTest.ts
import type { Vec2, ViewState } from "@/canvas/types";
import type { GeometryScene } from "@/core/geometry/types";
import { computeCompositeProperties } from "@/core/geometry/properties";
import { worldToScreen } from "@/canvas/utils/geom";

export type HitKind = "point" | "segment" | "circle" | "composite";

export interface HitResult {
  kind: HitKind;
  id: string;
  distancePx: number; // 命中点到图元的屏幕距离，用于排序
}

export interface HitTestOptions {
  pointRadiusPx?: number;
  segmentTolerancePx?: number;
  circleTolerancePx?: number;
}

// 这些值后续可以通过 UI 调整，这里先给一个经验默认值
const DEFAULT_POINT_RADIUS = 10;
const DEFAULT_SEGMENT_TOL = 5;
const DEFAULT_CIRCLE_TOL = 4;

// 点优先，其次线段，再圆
const KIND_WEIGHT: Record<HitKind, number> = {
  point: 0,
  segment: 1,
  composite: 2,
  circle: 3,
};

export function hitTestScene(
  scene: GeometryScene,
  view: ViewState,
  screenPos: Vec2,
  opts: HitTestOptions = {}
): HitResult | null {
  const pointRadius = opts.pointRadiusPx ?? DEFAULT_POINT_RADIUS;
  const segTol = opts.segmentTolerancePx ?? DEFAULT_SEGMENT_TOL;
  const circleTol = opts.circleTolerancePx ?? DEFAULT_CIRCLE_TOL;

  const hits: HitResult[] = [];

  // 1) 线段命中：计算点到线段的屏幕距离
  for (const seg of Object.values(scene.segments)) {
    const p1 = scene.points[seg.startPointId];
    const p2 = scene.points[seg.endPointId];
    if (!p1 || !p2) continue;

    const a = worldToScreen(view, { x: p1.x, y: p1.y });
    const b = worldToScreen(view, { x: p2.x, y: p2.y });

    const dist = distancePointToSegment(screenPos, a, b);
    if (dist <= segTol) {
      hits.push({ kind: "segment", id: seg.id, distancePx: dist });
    }
  }

  // 1.5) 组合图形命中：命中区域为多边形内部（不与线段竞争）
  for (const cmp of Object.values(scene.composites ?? {})) {
    try {
      const props = computeCompositeProperties(cmp, scene);
      const vertices = props.vertexPointIds
        .map((pid) => scene.points[pid])
        .filter((p): p is { x: number; y: number } => Boolean(p));
      if (vertices.length < 3) continue;

      const polygonScreen = vertices.map((v) => worldToScreen(view, v));
      if (isPointInPolygon(screenPos, polygonScreen)) {
        hits.push({ kind: "composite", id: cmp.id, distancePx: 0 });
      }
    } catch {
      // ignore composite property errors
    }
  }

  // 2) 点命中：直接比较 screen 距离
  for (const pt of Object.values(scene.points)) {
    const sp = worldToScreen(view, { x: pt.x, y: pt.y });
    const dx = sp.x - screenPos.x;
    const dy = sp.y - screenPos.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= pointRadius) {
      hits.push({ kind: "point", id: pt.id, distancePx: dist });
    }
  }

  // 3) 圆命中：只判断圆周（环带），不判断内部填充
  for (const circle of Object.values(scene.circles)) {
    const center = scene.points[circle.centerPointId];
    if (!center) continue;

    const sc = worldToScreen(view, { x: center.x, y: center.y });
    const rPx = circle.radius * view.zoom;
    if (!Number.isFinite(rPx) || rPx <= 0) continue;

    const dx = screenPos.x - sc.x;
    const dy = screenPos.y - sc.y;
    const distCenter = Math.hypot(dx, dy);
    const distToRing = Math.abs(distCenter - rPx);

    if (distToRing <= circleTol) {
      hits.push({ kind: "circle", id: circle.id, distancePx: distToRing });
    }
  }

  if (hits.length === 0) return null;

  // ✅ 排序：先按照 kind 权重（点优先），再按距离
  hits.sort((a, b) => {
    if (KIND_WEIGHT[a.kind] !== KIND_WEIGHT[b.kind]) return KIND_WEIGHT[a.kind] - KIND_WEIGHT[b.kind];
    return a.distancePx - b.distancePx;
  });

  return hits[0];
}

function distancePointToSegment(p: Vec2, a: Vec2, b: Vec2): number {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const abLen2 = abx * abx + aby * aby;

  if (abLen2 === 0) {
    const dx = p.x - a.x;
    const dy = p.y - a.y;
    return Math.hypot(dx, dy);
  }

  let t = ((p.x - a.x) * abx + (p.y - a.y) * aby) / abLen2;
  t = Math.max(0, Math.min(1, t));

  const projX = a.x + t * abx;
  const projY = a.y + t * aby;

  const dx = p.x - projX;
  const dy = p.y - projY;

  return Math.hypot(dx, dy);
}

function isPointInPolygon(p: Vec2, poly: Vec2[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;

    const intersect = yi > p.y !== yj > p.y && p.x < ((xj - xi) * (p.y - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}


