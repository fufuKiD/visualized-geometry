import { describe, it, expect } from "vitest";
import { drawSegment } from "../src/canvas/renderer/drawSegment";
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

describe("drawSegment", () => {
  it("should draw a line segment between two points", () => {
    const ctx = createMockCanvasContext();

    const segment = {
      id: "S1",
      type: "segment",
      startPointId: "P1",
      endPointId: "P2",
    } as any;

    const scene = {
      points: {
        P1: { id: "P1", type: "point", x: 100, y: 100 },
        P2: { id: "P2", type: "point", x: 200, y: 200 },
      },
      segments: {},
      circles: {},
    } as any;

    const selection = {
      selectedIds: new Set<string>(), // 未选中
      hoveredId: undefined,
    };

    drawSegment(ctx as any, segment, scene, view, selection);

    const a = worldToScreen(view, { x: 100, y: 100 });
    const b = worldToScreen(view, { x: 200, y: 200 });

    expect(ctx.moveTo).toHaveBeenCalledWith(a.x, a.y);
    expect(ctx.lineTo).toHaveBeenCalledWith(b.x, b.y);
    expect(ctx.strokeStyle).toBe("#111827");
    expect(ctx.lineWidth).toBe(1.5);
  });

  it("should highlight the segment when selected", () => {
    const ctx = createMockCanvasContext();

    const segment = {
      id: "S1",
      type: "segment",
      startPointId: "P1",
      endPointId: "P2",
    } as any;

    const scene = {
      points: {
        P1: { id: "P1", type: "point", x: 100, y: 100 },
        P2: { id: "P2", type: "point", x: 200, y: 200 },
      },
      segments: {},
      circles: {},
    } as any;

    const selection = {
      selectedIds: new Set<string>(["S1"]), // 选中
      hoveredId: undefined,
    };

    drawSegment(ctx as any, segment, scene, view, selection);

    // 高亮时只关心样式
    expect(ctx.lineWidth).toBe(3);
    expect(ctx.strokeStyle).toBe("#2563eb");
  });
});
