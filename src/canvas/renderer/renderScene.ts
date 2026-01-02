// src/canvas/renderer/renderScene.ts
import type { GeometryScene } from "@/core/geometry/types";
import type { ViewState, SelectionState } from "@/canvas/types";
import { drawPoint } from "./drawPoint";
import { drawSegment } from "./drawSegment";
import { drawCircle } from "./drawCircle";
import { drawComposite } from "./drawComposite";
import { drawGrid } from "./drawGrid";

type RenderOptions = {
  showGrid?: boolean;
  theme?: 'dark' | 'light' | 'green';
};

export function renderScene(
  ctx: CanvasRenderingContext2D,
  scene: GeometryScene,
  view: ViewState,
  selection: SelectionState,
  opts: RenderOptions = {}
) {
  ctx.clearRect(0, 0, view.viewport.width, view.viewport.height);

  ctx.save();
  const bg = opts.theme === 'dark'
    ? '#e9edf5'
    : opts.theme === 'green'
      ? '#e8f1e8'
      : '#ffffff';
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, view.viewport.width, view.viewport.height);
  ctx.restore();

  if (opts.showGrid) {
    drawGrid(ctx, view, opts.theme);
  }

  for (const cmp of Object.values(scene.composites)) {
    drawComposite(ctx, cmp, scene, view, selection);
  }

  for (const c of Object.values(scene.circles)) {
    drawCircle(ctx, c, scene, view, selection);
  }

  for (const seg of Object.values(scene.segments)) {
    drawSegment(ctx, seg, scene, view, selection);
  }

  for (const pt of Object.values(scene.points)) {
    drawPoint(ctx, pt, view, selection, { radius: 5, showLabel: true });
  }

  // 关系标记默认不绘制，避免画布拥挤
}
