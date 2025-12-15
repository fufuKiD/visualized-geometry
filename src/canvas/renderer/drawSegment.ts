// src/canvas/renderer/drawSegment.ts

import type { GeometryScene, SegmentPrimitive } from "@/core/geometry/types";
import type { SelectionState } from "./drawPoint";

export function drawSegment(
  ctx: CanvasRenderingContext2D,
  seg: SegmentPrimitive,
  scene: GeometryScene,
  selection: SelectionState
) {
  const p1 = scene.points[seg.startPointId];
  const p2 = scene.points[seg.endPointId];
  if (!p1 || !p2) return;

  const isSelected = selection.selectedIds.has(seg.id);
  const isHovered = selection.hoveredId === seg.id;

  ctx.save();

  ctx.beginPath();
  ctx.moveTo(p1.x, p1.y);
  ctx.lineTo(p2.x, p2.y);

  ctx.lineWidth = isSelected ? 3 : 1.5;
  ctx.strokeStyle = isSelected ? "#2563eb" : isHovered ? "#f59e0b" : "#111827";
  ctx.stroke();

  ctx.restore();
}
