// src/canvas/renderer/renderScene.ts
import type { GeometryScene } from "@/core/geometry/types";
import type { ViewState, SelectionState } from "@/canvas/types";
import { drawPoint } from "./drawPoint";
import { drawSegment } from "./drawSegment";
import { drawCircle } from "./drawCircle";
import { drawRelation } from "./drawRelation";
import { drawComposite } from "./drawComposite";

export function renderScene(
  ctx: CanvasRenderingContext2D,
  scene: GeometryScene,
  view: ViewState,
  selection: SelectionState
) {
  ctx.clearRect(0, 0, view.viewport.width, view.viewport.height);

  ctx.save();
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, view.viewport.width, view.viewport.height);
  ctx.restore();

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

  // ✅ 最后绘制 relations，保证标记在最上层
  for (const rel of Object.values(scene.relations)) {
    drawRelation(ctx, rel as any, scene, view, selection);
  }
}
