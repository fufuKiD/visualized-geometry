import type { ViewState } from "@/canvas/types";
import { screenToWorld, worldToScreen } from "@/canvas/utils/geom";

function niceStep(rawWorld: number): number {
  const pow = Math.pow(10, Math.floor(Math.log10(rawWorld)));
  const n = rawWorld / pow;
  if (n <= 1) return 1 * pow;
  if (n <= 2) return 2 * pow;
  if (n <= 5) return 5 * pow;
  return 10 * pow;
}

type GridTheme = 'dark' | 'light' | 'green' | undefined;

export function drawGrid(ctx: CanvasRenderingContext2D, view: ViewState, theme: GridTheme = 'dark') {
  const { width, height } = view.viewport;

  // 目标屏幕间距 ~ 80 像素
  const targetPx = 80;
  const rawStepWorld = targetPx / view.zoom;
  const stepWorld = niceStep(rawStepWorld);

  // 计算屏幕四角对应的 world 坐标
  const topLeft = screenToWorld(view, { x: 0, y: 0 });
  const bottomRight = screenToWorld(view, { x: width, y: height });

  const minX = Math.min(topLeft.x, bottomRight.x);
  const maxX = Math.max(topLeft.x, bottomRight.x);
  const minY = Math.min(topLeft.y, bottomRight.y);
  const maxY = Math.max(topLeft.y, bottomRight.y);

  const startX = Math.floor(minX / stepWorld) * stepWorld;
  const endX = Math.ceil(maxX / stepWorld) * stepWorld;
  const startY = Math.floor(minY / stepWorld) * stepWorld;
  const endY = Math.ceil(maxY / stepWorld) * stepWorld;

  ctx.save();
  ctx.lineWidth = 1;
  const scale = view.zoom / 80;
  // 连续缩放字号，避免跳变；保持下限可读，上限更大
  const fontPx = Math.max(14, Math.min(36, 14 * scale));
  ctx.font = `${fontPx}px monospace`;
  ctx.textBaseline = "top";

  const gridColor = theme === 'dark'
    ? "rgba(148,163,184,0.25)"
    : theme === 'green'
      ? "rgba(59,87,72,0.25)"
      : "rgba(100,116,139,0.25)";
  const axisColor = theme === 'dark'
    ? "rgba(59,130,246,0.8)"
    : theme === 'green'
      ? "rgba(74,124,89,0.9)"
      : "rgba(37,99,235,0.85)";
  const labelColor = theme === 'dark'
    ? "rgba(59,130,246,0.9)"
    : theme === 'green'
      ? "rgba(55,94,72,0.9)"
      : "rgba(51,65,85,0.95)";

  // 次级网格线
  ctx.strokeStyle = gridColor;
  for (let x = startX; x <= endX; x += stepWorld) {
    const sp = worldToScreen(view, { x, y: 0 });
    ctx.beginPath();
    ctx.moveTo(sp.x, 0);
    ctx.lineTo(sp.x, height);
    ctx.stroke();
  }
  for (let y = startY; y <= endY; y += stepWorld) {
    const sp = worldToScreen(view, { x: 0, y });
    ctx.beginPath();
    ctx.moveTo(0, sp.y);
    ctx.lineTo(width, sp.y);
    ctx.stroke();
  }

  // 坐标轴：x=0, y=0
  ctx.strokeStyle = axisColor;
  ctx.lineWidth = 1.5;
  const yAxis = worldToScreen(view, { x: 0, y: 0 });
  ctx.beginPath();
  ctx.moveTo(yAxis.x, 0);
  ctx.lineTo(yAxis.x, height);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, yAxis.y);
  ctx.lineTo(width, yAxis.y);
  ctx.stroke();

  // 轴刻度文字（只在屏幕范围内绘制）
  ctx.fillStyle = labelColor;
  const labelStep = stepWorld;
  for (let x = startX; x <= endX; x += labelStep) {
    const sp = worldToScreen(view, { x, y: 0 });
    if (sp.x < 0 || sp.x > width) continue;
    ctx.fillText(x.toFixed(2).replace(/\.00$/, ""), sp.x + 4, yAxis.y + 4);
  }
  for (let y = startY; y <= endY; y += labelStep) {
    const sp = worldToScreen(view, { x: 0, y });
    if (sp.y < 0 || sp.y > height) continue;
    ctx.fillText(y.toFixed(2).replace(/\.00$/, ""), yAxis.x + 4, sp.y + 4);
  }

  ctx.restore();
}
