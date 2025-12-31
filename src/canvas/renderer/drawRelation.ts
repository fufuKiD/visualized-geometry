// src/canvas/renderer/drawRelation.ts
import type { GeometryScene } from "@/core/geometry/types";
import type { ViewState, SelectionState } from "@/canvas/types";
import { worldToScreen } from "@/canvas/utils/geom";

const REL_SYMBOL: Record<string, string> = {
  parallel: "∥",
  perpendicular: "⟂",
  equal_length: "=",
  equalLength: "=", // 兼容驼峰
  concurrent: "⨉",
  collinear: "⋯",
};

function getRelationType(rel: any): string {
  return String(rel?.relationType ?? rel?.type ?? rel?.kind ?? "relation");
}

function getEntityIds(rel: any): string[] {
  if (Array.isArray(rel?.entityIds)) return rel.entityIds;
  if (Array.isArray(rel?.entities)) return rel.entities;
  if (Array.isArray(rel?.entityRefs)) return rel.entityRefs;

  const ids: string[] = [];
  for (const k of ["aId", "bId", "lhsId", "rhsId", "firstId", "secondId", "startId", "endId"]) {
    if (rel?.[k]) ids.push(String(rel[k]));
  }
  return ids;
}

function roundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function relationAnchorWorld(scene: GeometryScene, rel: any): { x: number; y: number } | null {
  const ids = getEntityIds(rel);
  const pts: { x: number; y: number }[] = [];

  for (const eid of ids) {
    const p = (scene as any).points?.[eid];
    if (p) {
      pts.push({ x: p.x, y: p.y });
      continue;
    }

    const seg = (scene as any).segments?.[eid];
    if (seg) {
      const a = (scene as any).points?.[seg.startPointId];
      const b = (scene as any).points?.[seg.endPointId];
      if (a && b) pts.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
      continue;
    }

    const c = (scene as any).circles?.[eid];
    if (c) {
      const cc = (scene as any).points?.[c.centerPointId];
      if (cc) pts.push({ x: cc.x, y: cc.y });
      continue;
    }
  }

  if (pts.length === 0) return null;
  return {
    x: pts.reduce((s, v) => s + v.x, 0) / pts.length,
    y: pts.reduce((s, v) => s + v.y, 0) / pts.length,
  };
}

function relationMarkerOffset(relId: string): { x: number; y: number } {
  if (!relId) return { x: 0, y: 0 };
  let hash = 0;
  for (let i = 0; i < relId.length; i++) hash = (hash * 31 + relId.charCodeAt(i)) | 0;
  const angle = (Math.abs(hash) % 360) * (Math.PI / 180);
  const r = 12;
  return { x: Math.cos(angle) * r, y: Math.sin(angle) * r };
}

export function drawRelation(
  ctx: CanvasRenderingContext2D,
  rel: any,
  scene: GeometryScene,
  view: ViewState,
  selection: SelectionState
) {
  const anchorW = relationAnchorWorld(scene, rel);
  if (!anchorW) return;

  const id = String(rel?.id ?? "");
  const sp = worldToScreen(view, anchorW);
  const jitter = relationMarkerOffset(id);
  sp.x += jitter.x;
  sp.y += jitter.y;
  const isSelected = id && selection.selectedIds.has(id);
  const isHovered = id && selection.hoveredId === id;

  const t = getRelationType(rel);
  const symbol = REL_SYMBOL[t] ?? t;

  ctx.save();

  ctx.font = "12px ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto";
  ctx.textBaseline = "middle";
  ctx.textAlign = "center";

  const padX = 6;
  const textW = ctx.measureText(symbol).width;
  const w = Math.max(18, textW + padX * 2);
  const h = 18;

  const x = sp.x - w / 2;
  const y = sp.y - h / 2;

  ctx.fillStyle = "rgba(255,255,255,0.85)";
  roundRectPath(ctx, x, y, w, h, 8);
  ctx.fill();

  ctx.lineWidth = isSelected ? 3 : isHovered ? 2.25 : 1.5;
  ctx.strokeStyle = isSelected ? "#2563eb" : isHovered ? "#f59e0b" : "#111827";
  ctx.stroke();

  ctx.fillStyle = "#111827";
  ctx.fillText(symbol, sp.x, sp.y + 0.5);

  ctx.restore();
}
