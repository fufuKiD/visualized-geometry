// src/canvas/utils/geom.ts
import type { Vec2, ViewState } from "@/canvas/types";

/**
 * world 坐标：y 向上（数学直觉）
 * screen 坐标：canvas y 向下（浏览器默认）
 */
export function worldToScreen(view: ViewState, p: Vec2): Vec2 {
  const { width, height } = view.viewport;
  const dx = (p.x - view.center.x) * view.zoom;
  const dy = (p.y - view.center.y) * view.zoom;

  return {
    x: width / 2 + dx,
    y: height / 2 - dy, // y 翻转
  };
}

export function screenToWorld(view: ViewState, p: Vec2): Vec2 {
  const { width, height } = view.viewport;
  const dx = p.x - width / 2;
  const dy = p.y - height / 2;

  return {
    x: view.center.x + dx / view.zoom,
    y: view.center.y - dy / view.zoom,
  };
}

// 纯函数：按像素平移（未来 FR4 会用）
export function panByPixels(view: ViewState, deltaPx: Vec2): ViewState {
  return {
    ...view,
    center: {
      x: view.center.x - deltaPx.x / view.zoom,
      y: view.center.y + deltaPx.y / view.zoom,
    },
  };
}

export function clampZoom(z: number, min = 10, max = 2000): number {
  return Math.max(min, Math.min(max, z));
}

// 纯函数：以某个 screen 点为锚点缩放（未来滚轮缩放会用）
export function zoomAt(view: ViewState, factor: number, anchorScreen: Vec2): ViewState {
  const before = screenToWorld(view, anchorScreen);
  const nextZoom = clampZoom(view.zoom * factor);

  const tmp: ViewState = { ...view, zoom: nextZoom };
  const after = screenToWorld(tmp, anchorScreen);

  return {
    ...tmp,
    center: {
      x: tmp.center.x + (before.x - after.x),
      y: tmp.center.y + (before.y - after.y),
    },
  };
}
