import { describe, it, expect, beforeEach } from "vitest";
import { createPinia, setActivePinia } from "pinia";

import { useGeometryStore } from "@/stores/geometry";
import { useViewStore } from "@/stores/view";

function countPoints(store: ReturnType<typeof useGeometryStore>): number {
  return Object.keys(store.scene.points).length;
}

describe("undo/redo for geometry store", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it("undoes and redoes a point creation and restores view", () => {
    const geometry = useGeometryStore();
    const view = useViewStore();

    view.setView({ x: 10, y: 5 }, 120);

    const res = geometry.addPointFromInput("1", "2");
    expect(res.ok).toBe(true);
    expect(geometry.canUndo).toBe(true);
    expect(countPoints(geometry)).toBe(1);

    geometry.undo();
    expect(countPoints(geometry)).toBe(0);
    expect(view.center.x).toBeCloseTo(10, 6);
    expect(view.center.y).toBeCloseTo(5, 6);
    expect(view.zoom).toBe(120);
    expect(geometry.canRedo).toBe(true);

    geometry.redo();
    expect(countPoints(geometry)).toBe(1);
  });

  it("clears redo stack after a new action", () => {
    const geometry = useGeometryStore();

    geometry.addPointFromInput("0", "0");
    geometry.addPointFromInput("1", "1");
    geometry.undo();
    expect(geometry.canRedo).toBe(true);

    geometry.addPointFromInput("2", "2");
    expect(geometry.canRedo).toBe(false);
    expect(countPoints(geometry)).toBe(2);
  });

  it("records composite creation as a single history entry", () => {
    const geometry = useGeometryStore();
    expect(geometry.history.undoStack.length).toBe(0);

    geometry.createCompositeFromTemplate("square");

    expect(geometry.history.undoStack.length).toBe(1);
    expect(Object.keys(geometry.scene.composites).length).toBe(1);

    geometry.undo();
    expect(Object.keys(geometry.scene.composites).length).toBe(0);
    expect(countPoints(geometry)).toBe(0);
  });
});
