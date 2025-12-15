// src/canvas/types.ts

export type Vec2 = { x: number; y: number };

export type Viewport = {
  width: number;   // canvas 像素宽
  height: number;  // canvas 像素高
};

export type ViewState = {
  // 视图中心对应的 world 坐标
  center: Vec2;

  // zoom：每 1 个 world 单位对应多少像素（统一缩放，保证比例一致）
  zoom: number;

  // 当前 canvas 像素尺寸
  viewport: Viewport;
};

export type SelectionState = {
  selectedIds: Set<string>;
  hoveredId?: string;
};

export function createDefaultView(viewport: Viewport): ViewState {
  return {
    center: { x: 0, y: 0 },
    zoom: 80,
    viewport,
  };
}
