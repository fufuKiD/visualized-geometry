// src/canvas/renderer/drawCircle.ts
import type { CirclePrimitive, GeometryScene } from "@/core/geometry/types";
import type { SelectionState } from "./drawPoint";

export function drawCircle(
  ctx: CanvasRenderingContext2D,
  circle: CirclePrimitive,
  scene: GeometryScene,
  selection: SelectionState
) {
  const center = scene.points[circle.centerPointId];
  if (!center) return;

  const r = circle.radius;
  if (!Number.isFinite(r) || r <= 0) return;

  const isSelected = selection.selectedIds.has(circle.id); // Check if the circle is selected
  const isHovered = selection.hoveredId === circle.id;

  ctx.save();

  // Ensure lineWidth is set correctly before drawing
  ctx.lineWidth = isSelected ? 3 : 1.5;  // Set lineWidth based on selection

  // Draw circle
  ctx.beginPath();
  ctx.arc(center.x, center.y, r, 0, Math.PI * 2);
  ctx.strokeStyle = isSelected ? "#2563eb" : isHovered ? "#f59e0b" : "#111827";
  ctx.stroke();

  // Draw the center marker (cross)
  const s = 4;
  ctx.beginPath();
  ctx.moveTo(center.x - s, center.y);
  ctx.lineTo(center.x + s, center.y);
  ctx.moveTo(center.x, center.y - s);
  ctx.lineTo(center.x, center.y + s);
  ctx.lineWidth = 1.5; // Use thinner line for the cross
  ctx.strokeStyle = "#111827";
  ctx.stroke();

  ctx.restore();
}
