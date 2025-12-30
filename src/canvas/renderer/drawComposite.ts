import type { CompositeShape, GeometryScene } from "@/core/geometry/types";
import type { ViewState, SelectionState } from "@/canvas/types";
import { worldToScreen } from "@/canvas/utils/geom";

export function drawComposite(
  ctx: CanvasRenderingContext2D,
  composite: CompositeShape,
  scene: GeometryScene,
  view: ViewState,
  selection: SelectionState
) {
  // 基于 children 中的线段顺序绘制多边形轮廓
  const segments = composite.children
    .map((id) => scene.segments[id])
    .filter(Boolean);

  if (segments.length < 2) return;

  const vertices: { x: number; y: number }[] = [];
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    const p = scene.points[seg.startPointId];
    if (p) vertices.push({ x: p.x, y: p.y });
  }

  // 末尾补上最后一条边的终点，避免多边形不闭合
  const last = segments[segments.length - 1];
  const tailPoint = scene.points[last.endPointId];
  if (tailPoint) vertices.push({ x: tailPoint.x, y: tailPoint.y });

  if (vertices.length < 3) return;

  ctx.save();

  const isSelected = selection.selectedIds.has(composite.id);
  const fill = isSelected ? "rgba(59, 130, 246, 0.10)" : "rgba(59, 130, 246, 0.05)";
  const stroke = isSelected ? "#60a5fa" : "#93c5fd";

  ctx.beginPath();
  const first = worldToScreen(view, vertices[0]);
  ctx.moveTo(first.x, first.y);

  for (let i = 1; i < vertices.length; i++) {
    const v = worldToScreen(view, vertices[i]);
    ctx.lineTo(v.x, v.y);
  }
  ctx.closePath();

  ctx.fillStyle = fill;
  ctx.strokeStyle = stroke;
  ctx.lineWidth = isSelected ? 2 : 1;
  ctx.setLineDash([6, 4]);
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}
