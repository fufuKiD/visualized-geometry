// tests/hitTest.spec.ts
import { describe, it, expect } from "vitest";
import { hitTestScene } from "../src/canvas/utils/hitTest";
import { worldToScreen } from "../src/canvas/utils/geom";
import type { ViewState } from "../src/canvas/types";

const view: ViewState = {
  center: { x: 0, y: 0 },
  zoom: 1,
  viewport: {
    width: 800,
    height: 600,
  },
};

describe("Canvas hit testing (FR3.3)", () => {
  it("hits a point when clicking near it", () => {
    const scene = {
      points: {
        P1: { id: "P1", type: "point", x: 0, y: 0 },
      },
      segments: {},
      circles: {},
      relations: {},     // ✅ 必须补
      composites: {},    // ✅ 建议补
    } as any;

    const sp = worldToScreen(view, { x: 0, y: 0 });
    const click = { x: sp.x + 2, y: sp.y + 1 };

    const hit = hitTestScene(scene, view, click);

    expect(hit).not.toBeNull();
    expect(hit!.kind).toBe("point");
    expect(hit!.id).toBe("P1");
  });

  it("hits a segment when no points are near", () => {
    const scene = {
      points: {},
      segments: {
        S1: {
          id: "S1",
          type: "segment",
          startPointId: "P1",
          endPointId: "P2",
        },
      },
      circles: {},
      relations: {},     // ✅ 必须补
      composites: {},    // ✅ 建议补
    } as any;

    // 给线段端点补点
    // 端点放远一些，确保“附近无点”
    (scene.points as any).P1 = { id: "P1", type: "point", x: -20, y: 0 };
    (scene.points as any).P2 = { id: "P2", type: "point", x: 20, y: 0 };

    const midWorld = { x: 0, y: 0 };
    const click = worldToScreen(view, midWorld);

    const hit = hitTestScene(scene, view, click);

    expect(hit).not.toBeNull();
    expect(hit!.kind).toBe("segment");
    expect(hit!.id).toBe("S1");
  });

  it("prefers point over segment when both are under cursor", () => {
    const scene = {
      points: {
        P1: { id: "P1", type: "point", x: 0, y: 0 },
      },
      segments: {
        S1: {
          id: "S1",
          type: "segment",
          startPointId: "P2",
          endPointId: "P3",
        },
      },
      circles: {},
      relations: {},     // ✅ 必须补
      composites: {},    // ✅ 建议补
    } as any;

    (scene.points as any).P2 = { id: "P2", type: "point", x: -1, y: 0 };
    (scene.points as any).P3 = { id: "P3", type: "point", x: 1, y: 0 };

    const click = worldToScreen(view, { x: 0, y: 0 });

    const hit = hitTestScene(scene, view, click);

    expect(hit).not.toBeNull();
    expect(hit!.kind).toBe("point");
    expect(hit!.id).toBe("P1");
  });

  it("hits a circle ring when clicking near the circumference", () => {
    const scene = {
      points: {
        O: { id: "O", type: "point", x: 0, y: 0 },
      },
      segments: {},
      circles: {
        C1: {
          id: "C1",
          type: "circle",
          centerPointId: "O",
          radius: 50,
        },
      },
      relations: {},     // ✅ 必须补
      composites: {},    // ✅ 建议补
    } as any;

    const centerScreen = worldToScreen(view, { x: 0, y: 0 });
    const click = { x: centerScreen.x + 50, y: centerScreen.y }; // 在右侧圆周上

    const hit = hitTestScene(scene, view, click);

    expect(hit).not.toBeNull();
    expect(hit!.kind).toBe("circle");
    expect(hit!.id).toBe("C1");
  });

  it("returns null when nothing is under cursor", () => {
    const scene = {
      points: {},
      segments: {},
      circles: {},
      relations: {},     // ✅ 必须补
      composites: {},    // ✅ 建议补
    } as any;

    const click = { x: 10, y: 10 };
    const hit = hitTestScene(scene, view, click);

    expect(hit).toBeNull();
  });
});
