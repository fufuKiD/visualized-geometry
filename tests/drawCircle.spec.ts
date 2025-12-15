import { describe, it, expect } from "vitest";
import { drawCircle } from "../src/canvas/renderer/drawCircle";
import { worldToScreen } from "../src/canvas/utils/geom";
import type { ViewState } from "../src/canvas/types";
import { createMockCanvasContext } from "./utils";

const view: ViewState = {
  center: { x: 0, y: 0 },
  zoom: 1,
  viewport: {
    width: 800,
    height: 600,
  },
};

describe("drawCircle", () => {
  it("should draw a circle with the correct radius and center", () => {
    const ctx = createMockCanvasContext();

    const circle = {
      id: "C1",
      type: "circle",
      centerPointId: "P1",
      radius: 50, // world 半径
    } as any;

    const scene = {
      points: {
        P1: { id: "P1", type: "point", x: 100, y: 100 },
      },
      circles: {},
      segments: {},
    } as any;

    const selection = {
      selectedIds: new Set<string>(), // 未选中
      hoveredId: undefined,
    };

    drawCircle(ctx as any, circle, scene, view, selection);

    const sc = worldToScreen(view, { x: 100, y: 100 });
    const rPx = circle.radius * view.zoom;

    // 第一次 arc 画圆周
    expect(ctx.arc).toHaveBeenNthCalledWith(
      1,
      sc.x,
      sc.y,
      rPx,
      0,
      Math.PI * 2
    );

    // 第 0 个 stroke 快照，对应圆周
    expect(ctx.__strokes[0]).toEqual({
      lineWidth: 1.5,
      strokeStyle: "#111827",
    });
  });

  it("should highlight the circle when selected", () => {
    const ctx = createMockCanvasContext();

    const circle = {
      id: "C1",
      type: "circle",
      centerPointId: "P1",
      radius: 50,
    } as any;

    const scene = {
      points: {
        P1: { id: "P1", type: "point", x: 100, y: 100 },
      },
      circles: {},
      segments: {},
    } as any;

    const selection = {
      selectedIds: new Set<string>(["C1"]), // 选中
      hoveredId: undefined,
    };

    drawCircle(ctx as any, circle, scene, view, selection);

    // 约定：__strokes[0] 是圆周；__strokes[1] 是圆心十字
    expect(ctx.__strokes[0]).toEqual({
      lineWidth: 3,
      strokeStyle: "#2563eb",
    });
    expect(ctx.__strokes[1]).toEqual({
      lineWidth: 1.5,
      strokeStyle: "#111827",
    });
  });
});
