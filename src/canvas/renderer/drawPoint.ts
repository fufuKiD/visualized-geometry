// src/canvas/renderer/drawPoint.ts
import type { PointPrimitive } from "@/core/geometry/types";
import type { ViewState, SelectionState } from "@/canvas/types";
import { worldToScreen } from "@/canvas/utils/geom";

type DrawPointOptions = {
  radius?: number;     // screen 半径（像素）
  showLabel?: boolean;
};

export function drawPoint(
  ctx: CanvasRenderingContext2D,
  pt: PointPrimitive,
  view: ViewState,
  selection: SelectionState,
  opts: DrawPointOptions = {}
) {
  const radius: number = opts.radius ?? 5;
  const showLabel = opts.showLabel ?? true;

  const isSelected = selection.selectedIds.has(pt.id);
  const isHovered = selection.hoveredId === pt.id;

  const label = pt.label ?? pt.id;

  // world -> screen
  const sp = worldToScreen(view, { x: pt.x, y: pt.y });

  ctx.save();

  ctx.beginPath();
  ctx.arc(sp.x, sp.y, radius, 0, Math.PI * 2);
  ctx.fillStyle = "#111827";
  ctx.fill();

  if (isSelected || isHovered) {
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, radius + 4, 0, Math.PI * 2);
    ctx.lineWidth = 2;
    ctx.strokeStyle = isSelected ? "#2563eb" : "#f59e0b";
    ctx.stroke();
  }

  if (showLabel) {
    const scale = view.zoom / 80;
    // 连续缩放字号，目的：高倍率也清晰，低倍率仍可读
    const fontPx = Math.max(14, Math.min(32, 16 * scale));
    ctx.font = `${fontPx}px ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto`;
    ctx.fillStyle = "#111827";
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.fillText(label, sp.x + radius + 6, sp.y - radius - 2);
  }

  ctx.restore();
}
