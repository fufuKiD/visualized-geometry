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
  const isHovered = selection.hoveredId === composite.id;
  const fill = isSelected
    ? "rgba(59, 130, 246, 0.16)"
    : isHovered
    ? "rgba(59, 130, 246, 0.10)"
    : "rgba(59, 130, 246, 0.06)";
  const stroke = isSelected ? "#60a5fa" : isHovered ? "#7dd3fc" : "#93c5fd";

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
  ctx.lineWidth = isSelected ? 2.4 : isHovered ? 1.6 : 1;
  ctx.setLineDash([6, 4]);
  ctx.fill();
  ctx.stroke();

  // 标注组合标签（模板 key 或 label），方便在 Canvas 上识别
  const centroid = polygonCentroid(vertices);
  const centerScreen = worldToScreen(view, centroid);
  const label = composite.label ?? composite.templateKey ?? composite.id;

  if (label) {
    ctx.font = "12px sans-serif";
    const metrics = ctx.measureText(label);
    const padding = 4;
    const boxWidth = metrics.width + padding * 2;
    const boxHeight = 16;
    const boxX = centerScreen.x - boxWidth / 2;
    const boxY = centerScreen.y - boxHeight / 2;

    ctx.fillStyle = "rgba(15, 23, 42, 0.75)";
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1;
    ctx.fillRect(boxX, boxY, boxWidth, boxHeight);
    ctx.strokeRect(boxX, boxY, boxWidth, boxHeight);

    ctx.fillStyle = stroke;
    ctx.fillText(label, centerScreen.x - metrics.width / 2, boxY + boxHeight - padding);
  }

  ctx.restore();
}

function polygonCentroid(vertices: { x: number; y: number }[]): { x: number; y: number } {
  const n = vertices.length;
  if (n === 0) return { x: 0, y: 0 };

  let areaAcc = 0;
  let cx = 0;
  let cy = 0;

  for (let i = 0; i < n; i++) {
    const p = vertices[i];
    const q = vertices[(i + 1) % n];
    const cross = p.x * q.y - q.x * p.y;
    areaAcc += cross;
    cx += (p.x + q.x) * cross;
    cy += (p.y + q.y) * cross;
  }

  areaAcc *= 0.5;
  if (Math.abs(areaAcc) < 1e-6) {
    // 退化或极小面积时，退回到简单平均值
    const sum = vertices.reduce(
      (acc, v) => ({ x: acc.x + v.x, y: acc.y + v.y }),
      { x: 0, y: 0 }
    );
    return { x: sum.x / n, y: sum.y / n };
  }

  return {
    x: cx / (6 * areaAcc),
    y: cy / (6 * areaAcc),
  };
}
