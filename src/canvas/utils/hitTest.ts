// src/canvas/utils/hitTest.ts
import type { Vec2, ViewState } from "@/canvas/types";
import type { GeometryScene, Relation } from "@/core/geometry/types";
import { worldToScreen } from "@/canvas/utils/geom";

export type HitKind = "point" | "segment" | "circle" | "relation";

export interface HitResult {
  kind: HitKind;
  id: string;
  distancePx: number; // 命中点到图元的屏幕距离，用于排序
}

export interface HitTestOptions {
  pointRadiusPx?: number;
  segmentTolerancePx?: number;
  circleTolerancePx?: number;
  relationRadiusPx?: number;
}

// 这些值后续可以通过 UI 调整，这里先给一个经验默认值
const DEFAULT_POINT_RADIUS = 10;
const DEFAULT_SEGMENT_TOL = 5;
const DEFAULT_CIRCLE_TOL = 4;
const DEFAULT_RELATION_RADIUS = 28;

// 点优先，其次 relation（因为有可视化标记），再线段，再圆
const KIND_WEIGHT: Record<HitKind, number> = {
  relation: -1, // 让关系标记更容易被点中
  point: 0,
  segment: 2,
  circle: 3,
};

function relationMarkerOffset(relId: string): { x: number; y: number } {
  if (!relId) return { x: 0, y: 0 };
  // 基于 id 的轻量抖动，避免多个关系标签完全重叠
  let hash = 0;
  for (let i = 0; i < relId.length; i++) hash = (hash * 31 + relId.charCodeAt(i)) | 0;
  const angle = (Math.abs(hash) % 360) * (Math.PI / 180);
  const r = 12;
  return { x: Math.cos(angle) * r, y: Math.sin(angle) * r };
}

function relationAnchorWorld(scene: GeometryScene, rel: Relation): { x: number; y: number } | null {
  const pts: { x: number; y: number }[] = [];

  for (const eid of rel.entityIds ?? []) {
    const p = scene.points[eid];
    if (p) {
      pts.push({ x: p.x, y: p.y });
      continue;
    }

    const seg = scene.segments[eid];
    if (seg) {
      const a = scene.points[seg.startPointId];
      const b = scene.points[seg.endPointId];
      if (a && b) pts.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
      continue;
    }

    const c = scene.circles[eid];
    if (c) {
      const cc = scene.points[c.centerPointId];
      if (cc) pts.push({ x: cc.x, y: cc.y });
      continue;
    }
  }

  if (pts.length === 0) return null;

  const x = pts.reduce((s, v) => s + v.x, 0) / pts.length;
  const y = pts.reduce((s, v) => s + v.y, 0) / pts.length;
  return { x, y };
}

export function hitTestScene(
  scene: GeometryScene,
  view: ViewState,
  screenPos: Vec2,
  opts: HitTestOptions = {}
): HitResult | null {
  const pointRadius = opts.pointRadiusPx ?? DEFAULT_POINT_RADIUS;
  const segTol = opts.segmentTolerancePx ?? DEFAULT_SEGMENT_TOL;
  const circleTol = opts.circleTolerancePx ?? DEFAULT_CIRCLE_TOL;
  const relRadius = opts.relationRadiusPx ?? DEFAULT_RELATION_RADIUS;

  const hits: HitResult[] = [];

  // 1) relation 命中：点到“关系标记锚点”的距离
  for (const rel of Object.values(scene.relations)) {
    const anchorW = relationAnchorWorld(scene, rel as any);
    if (!anchorW) continue;

    const sp = worldToScreen(view, anchorW);
    const jitter = relationMarkerOffset((rel as any).id ?? "");
    const px = sp.x + jitter.x;
    const py = sp.y + jitter.y;
    const dx = px - screenPos.x;
    const dy = py - screenPos.y;
    const dist = Math.hypot(dx, dy);

    // 采用近似的矩形命中框（宽 72px、高 36px），同时保留圆形兜底
    const halfW = 36;
    const halfH = 18;
    const inRect = Math.abs(dx) <= halfW && Math.abs(dy) <= halfH;

    if (inRect || dist <= relRadius) {
      hits.push({ kind: "relation", id: (rel as any).id, distancePx: dist });
    }
  }

  // 2) 线段命中：计算点到线段的屏幕距离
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

  // 3) 点命中：直接比较 screen 距离
  for (const pt of Object.values(scene.points)) {
    const sp = worldToScreen(view, { x: pt.x, y: pt.y });
    const dx = sp.x - screenPos.x;
    const dy = sp.y - screenPos.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= pointRadius) {
      hits.push({ kind: "point", id: pt.id, distancePx: dist });
    }
  }

  // 4) 圆命中：只判断圆周（环带），不判断内部填充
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

  // ✅ 排序：先按照 kind 权重（点/关系优先），再按距离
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
