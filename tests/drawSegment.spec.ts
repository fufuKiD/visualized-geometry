import { describe, it, expect, vi } from "vitest";
import { drawSegment } from "../src/canvas/renderer/drawSegment";
import { createMockCanvasContext } from "./utils"; // 假设你有这个工具来模拟 canvas ctx

describe("drawSegment", () => {
  it("should draw a line segment between two points", () => {
    const ctx = createMockCanvasContext();
    const segment = {
      id: "S1",
      startPointId: "P1",
      endPointId: "P2",
    };

    const scene = {
      points: {
        P1: { id: "P1", x: 100, y: 100 },
        P2: { id: "P2", x: 200, y: 200 },
      },
    };

    drawSegment(ctx, segment, scene, { selectedIds: new Set() });

    expect(ctx.moveTo).toHaveBeenCalledWith(100, 100);
    expect(ctx.lineTo).toHaveBeenCalledWith(200, 200);
    expect(ctx.strokeStyle).toBe("#111827");
  });

  it("should highlight the segment when selected", () => {
    const ctx = createMockCanvasContext();
    const segment = {
      id: "S1",
      startPointId: "P1",
      endPointId: "P2",
    };

    const scene = {
      points: {
        P1: { id: "P1", x: 100, y: 100 },
        P2: { id: "P2", x: 200, y: 200 },
      },
    };

    drawSegment(ctx, segment, scene, { selectedIds: new Set(["S1"]) });

    expect(ctx.lineWidth).toBe(3); // Line width increases when selected
    expect(ctx.strokeStyle).toBe("#2563eb");
  });
});
