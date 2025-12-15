// src/canvas/renderer/drawCircle.ts
import type { CirclePrimitive, GeometryScene } from "@/core/geometry/types";
import type { ViewState, SelectionState } from "@/canvas/types"; // 从正确的文件导入
import { worldToScreen } from "@/canvas/utils/geom";

export function drawCircle(
  ctx: CanvasRenderingContext2D,
  circle: CirclePrimitive,
  scene: GeometryScene,
  view: ViewState,
  selection: SelectionState
) {
  const center = scene.points[circle.centerPointId];
  if (!center) return;

  const rWorld = circle.radius;
  if (!Number.isFinite(rWorld) || rWorld <= 0) return;

  const isSelected = selection.selectedIds.has(circle.id);
  const isHovered = selection.hoveredId === circle.id;

  const sc = worldToScreen(view, { x: center.x, y: center.y });
  const rPx = rWorld * view.zoom;

  ctx.save();

  ctx.lineWidth = isSelected ? 3 : 1.5;

  // circle
  ctx.beginPath();
  ctx.arc(sc.x, sc.y, rPx, 0, Math.PI * 2);
  ctx.strokeStyle = isSelected ? "#2563eb" : isHovered ? "#f59e0b" : "#111827";
  ctx.stroke();

  // center cross（像素尺寸固定，不随 zoom 变）
  const s = 4;
  ctx.beginPath();
  ctx.moveTo(sc.x - s, sc.y);
  ctx.lineTo(sc.x + s, sc.y);
  ctx.moveTo(sc.x, sc.y - s);
  ctx.lineTo(sc.x, sc.y + s);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = "#111827";
  ctx.stroke();

  ctx.restore();
}
