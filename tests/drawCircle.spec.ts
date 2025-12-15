import { describe, it, expect } from "vitest";
import { drawCircle } from "../src/canvas/renderer/drawCircle";
import { createMockCanvasContext } from "./utils";

describe("drawCircle", () => {
  it("should draw a circle with the correct radius and center", () => {
    const ctx = createMockCanvasContext();
    const circle = { id: "C1", centerPointId: "P1", radius: 50 };
    const scene = { points: { P1: { id: "P1", x: 100, y: 100 } } };

    drawCircle(ctx, circle, scene as any, { selectedIds: new Set() } as any);

    expect(ctx.arc).toHaveBeenCalledWith(100, 100, 50, 0, Math.PI * 2);

    // 第一次 stroke 是圆周
    expect(ctx.__strokes[0]).toEqual({ lineWidth: 1.5, strokeStyle: "#111827" });
  });

  it("should highlight the circle when selected", () => {
    const ctx = createMockCanvasContext();
    const circle = { id: "C1", centerPointId: "P1", radius: 50 };
    const scene = { points: { P1: { id: "P1", x: 100, y: 100 } } };

    drawCircle(ctx, circle, scene as any, { selectedIds: new Set(["C1"]) } as any);

    // 约定：第 0 次 stroke 画圆周；第 1 次 stroke 画十字
    expect(ctx.__strokes[0]).toEqual({ lineWidth: 3, strokeStyle: "#2563eb" });
    expect(ctx.__strokes[1]).toEqual({ lineWidth: 1.5, strokeStyle: "#111827" });
  });
});
