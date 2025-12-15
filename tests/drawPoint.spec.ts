import { describe, it, expect, vi } from "vitest";
import { drawPoint } from "../src/canvas/renderer/drawPoint";
import { createMockCanvasContext } from "./utils"; // 假设你有这个工具来模拟 canvas ctx

describe("drawPoint", () => {
  it("should draw a point with the correct position", () => {
    const ctx = createMockCanvasContext();
    const point = {
      id: "P1",
      label: "A",
      x: 100,
      y: 100,
    };

    drawPoint(ctx, point, { selectedIds: new Set() }, { radius: 5, showLabel: true });

    expect(ctx.arc).toHaveBeenCalledWith(100, 100, 5, 0, Math.PI * 2);
    expect(ctx.fillText).toHaveBeenCalledWith("A", 111, 93); // Assuming label position logic
  });

  it("should highlight the point when selected", () => {
    const ctx = createMockCanvasContext();
    const point = { id: "P1", label: "A", x: 100, y: 100 };

    drawPoint(ctx, point, { selectedIds: new Set(["P1"]) }, { radius: 5, showLabel: true });

    expect(ctx.arc).toHaveBeenCalledWith(100, 100, 9, 0, Math.PI * 2); // larger radius for highlight
    expect(ctx.strokeStyle).toBe("#2563eb");
  });
});
