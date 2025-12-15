import { describe, it, expect } from "vitest";
import { drawPoint } from "../src/canvas/renderer/drawPoint";
import { worldToScreen } from "../src/canvas/utils/geom";
import type { ViewState } from "../src/canvas/types";
import { createMockCanvasContext } from "./utils";

const view: ViewState = {
  center: { x: 0, y: 0 },
  zoom: 1, // 简单一点，半径不缩放
  viewport: {
    width: 800,
    height: 600,
  },
};

describe("drawPoint", () => {
  it("should draw a point with the correct position", () => {
    const ctx = createMockCanvasContext();

    // 这里只用到 id / label / x / y，其他字段在实现里没访问
    const point = {
      id: "P1",
      type: "point",
      label: "A",
      x: 100,
      y: 100,
    } as any;

    const selection = {
      selectedIds: new Set<string>(), // 未选中
      hoveredId: undefined,
    };

    drawPoint(ctx as any, point, view, selection, {
      radius: 5,
      showLabel: true,
    });

    const sp = worldToScreen(view, { x: point.x, y: point.y });

    // 第 1 次 arc：主圆
    expect(ctx.arc).toHaveBeenNthCalledWith(
      1,
      sp.x,
      sp.y,
      5,
      0,
      Math.PI * 2
    );

    // 文本位置逻辑：x + radius + 6, y - radius - 2
    expect(ctx.fillText).toHaveBeenCalledWith(
      "A",
      sp.x + 5 + 6,
      sp.y - 5 - 2
    );
  });

  it("should highlight the point when selected", () => {
    const ctx = createMockCanvasContext();

    const point = {
      id: "P1",
      type: "point",
      label: "A",
      x: 100,
      y: 100,
    } as any;

    const selection = {
      selectedIds: new Set<string>(["P1"]), // 被选中
      hoveredId: undefined,
    };

    drawPoint(ctx as any, point, view, selection, {
      radius: 5,
      showLabel: true,
    });

    const sp = worldToScreen(view, { x: point.x, y: point.y });

    // 第 1 次 arc：主圆，半径 5
    expect(ctx.arc).toHaveBeenNthCalledWith(
      1,
      sp.x,
      sp.y,
      5,
      0,
      Math.PI * 2
    );

    // 第 2 次 arc：高亮圈，半径 radius + 4 = 9
    expect(ctx.arc).toHaveBeenNthCalledWith(
      2,
      sp.x,
      sp.y,
      9,
      0,
      Math.PI * 2
    );

    // 高亮颜色
    expect(ctx.strokeStyle).toBe("#2563eb");
  });
});
