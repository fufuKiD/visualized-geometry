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

  const dir = { x: b.x - a.x, y: b.y - a.y };
  const screenLen = Math.hypot(dir.x, dir.y);
  if (screenLen < 1e-3) return;

  const mode = seg.drawMode ?? "segment";
  const maxSpan = Math.hypot(view.viewport.width, view.viewport.height) * 0.6;
  const nx = dir.x / screenLen;
  const ny = dir.y / screenLen;

  let start = a;
  let end = b;

  if (mode === "ray") {
    start = a;
    end = { x: a.x + nx * maxSpan, y: a.y + ny * maxSpan };
  } else if (mode === "line") {
    start = { x: a.x - nx * maxSpan, y: a.y - ny * maxSpan };
    end = { x: a.x + nx * maxSpan, y: a.y + ny * maxSpan };
  }

  ctx.save();

  ctx.beginPath();
  ctx.moveTo(start.x, start.y);
  ctx.lineTo(end.x, end.y);

  ctx.lineWidth = isSelected ? 3 : 1.5;
  ctx.strokeStyle = isSelected ? "#2563eb" : isHovered ? "#f59e0b" : "#111827";
  if (!isSelected && seg.style === "dashed") {
    ctx.setLineDash([8, 6]);
  }
  ctx.stroke();

  ctx.restore();
}
