// src/canvas/renderer/renderScene.ts

import type { GeometryScene } from "@/core/geometry/types";
import { drawPoint, type SelectionState } from "./drawPoint";
import { drawSegment } from "./drawSegment";
import { drawCircle } from "./drawCircle";

export type ViewState = {
  width: number;
  height: number;
};

export function renderScene(
  ctx: CanvasRenderingContext2D,
  scene: GeometryScene,
  view: ViewState,
  selection: SelectionState
) {
  // clear
  ctx.clearRect(0, 0, view.width, view.height);

  // background（可选）
  ctx.save();
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, view.width, view.height);
  ctx.restore();

  // ===== 渲染顺序（为后续 FR3.1/FR3.3/FR4 打基础）=====
  // 1) circles
  for (const c of Object.values(scene.circles)) {
    drawCircle(ctx, c, scene, selection);
  }

  // 2) segments
  for (const seg of Object.values(scene.segments)) {
    drawSegment(ctx, seg, scene, selection);
  }

  // 3) points（点盖在上层，视觉更清晰）
  for (const pt of Object.values(scene.points)) {
    drawPoint(ctx, pt, selection, { radius: 5, showLabel: true });
  }

  // 4) relations（下一步再加）
}
