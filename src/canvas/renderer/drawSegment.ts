// src/canvas/renderer/drawSegment.ts
import type { GeometryScene, SegmentPrimitive } from "@/core/geometry/types";
import type { ViewState, SelectionState } from "@/canvas/types";
import { worldToScreen } from "@/canvas/utils/geom";

export function drawSegment(
  ctx: CanvasRenderingContext2D,
  seg: SegmentPrimitive,
  scene: GeometryScene,
  view: ViewState,
  selection: SelectionState
) {
  const p1 = scene.points[seg.startPointId];
  const p2 = scene.points[seg.endPointId];
  if (!p1 || !p2) return;

  const isSelected = selection.selectedIds.has(seg.id);
  const isHovered = selection.hoveredId === seg.id;

  const a = worldToScreen(view, { x: p1.x, y: p1.y });
  const b = worldToScreen(view, { x: p2.x, y: p2.y });

  ctx.save();

  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);

  ctx.lineWidth = isSelected ? 3 : 1.5;
  ctx.strokeStyle = isSelected ? "#2563eb" : isHovered ? "#f59e0b" : "#111827";
  ctx.stroke();

  ctx.restore();
}
