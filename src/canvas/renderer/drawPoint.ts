// src/canvas/renderer/drawPoint.ts
import type { PointPrimitive } from "@/core/geometry/types";

export type SelectionState = {
  selectedIds: Set<string>;
  hoveredId?: string;
};

type DrawPointOptions = {
  radius?: number;
  showLabel?: boolean;
};

export function drawPoint(
  ctx: CanvasRenderingContext2D,
  pt: PointPrimitive,
  selection: SelectionState,
  opts: DrawPointOptions = {}
) {
  const radius: number = opts.radius ?? 5;       // ✅ 保证是 number
  const showLabel = opts.showLabel ?? true;

  const isSelected = selection.selectedIds.has(pt.id);
  const isHovered = selection.hoveredId === pt.id;

  const label = pt.label ?? pt.id;               // label 可选没关系

  ctx.save();

  // ✅ pt.x / pt.y 在 PointPrimitive 里是 number
  ctx.beginPath();
  ctx.arc(pt.x, pt.y, radius, 0, Math.PI * 2);
  ctx.fillStyle = "#111827";
  ctx.fill();

  if (isSelected || isHovered) {
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, radius + 4, 0, Math.PI * 2);
    ctx.lineWidth = 2;
    ctx.strokeStyle = isSelected ? "#2563eb" : "#f59e0b";
    ctx.stroke();
  }

  if (showLabel) {
    ctx.font = "14px ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto";
    ctx.fillStyle = "#111827";
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.fillText(label, pt.x + radius + 6, pt.y - radius - 2);
  }

  ctx.restore();
}
