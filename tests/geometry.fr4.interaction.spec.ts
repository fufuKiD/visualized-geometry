// tests/geometry.fr4.interaction.spec.ts
import { describe, it, expect, beforeEach } from "vitest";
import { setActivePinia, createPinia } from "pinia";
import { useGeometryStore } from "@/stores/geometry";

describe("FR4 交互相关几何仓库动作", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it("FR4.1 通过世界坐标创建点", () => {
    const store = useGeometryStore();

    const result = store.addPointAtWorldPosition(1.234, -2.5);
    expect(result.ok).toBe(true);
    expect(result.pointId).toBeDefined();

    const id = result.pointId as string;
    const p = store.scene.points[id];

    expect(p).toBeDefined();
    expect(p.x).toBeCloseTo(1.234, 3);
    expect(p.y).toBeCloseTo(-2.5, 3);
    expect(p.xExpr).toBe("1.234");
    expect(p.yExpr).toBe("-2.500");
  });

  it("FR4.2 拖拽更新点坐标", () => {
    const store = useGeometryStore();

    const r1 = store.addPointAtWorldPosition(0, 0);
    const id = r1.pointId as string;

    store.updatePointPosition(id, 3.14159, 2.71828);
    const p = store.scene.points[id];

    expect(p.x).toBeCloseTo(3.142, 3);
    expect(p.y).toBeCloseTo(2.718, 3);
    expect(p.xExpr).toBe("3.142");
    expect(p.yExpr).toBe("2.718");
  });

  it("FR4.3 使用已有两点创建线段", () => {
    const store = useGeometryStore();

    const p1 = store.addPointAtWorldPosition(0, 0);
    const p2 = store.addPointAtWorldPosition(1, 1);

    const r = store.addSegmentBetweenPoints(
      p1.pointId as string,
      p2.pointId as string
    );

    expect(r.ok).toBe(true);
    expect(r.segmentId).toBeDefined();

    const seg = store.scene.segments[r.segmentId as string];
    expect(seg).toBeDefined();
    expect(seg.startPointId).toBe(p1.pointId);
    expect(seg.endPointId).toBe(p2.pointId);
  });

  it("FR4.3 使用两点创建圆", () => {
    const store = useGeometryStore();

    const centerRes = store.addPointAtWorldPosition(0, 0);
    const rpRes = store.addPointAtWorldPosition(3, 4);

    const r = store.addCircleFromPoints(
      centerRes.pointId as string,
      rpRes.pointId as string
    );

    expect(r.ok).toBe(true);
    expect(r.circleId).toBeDefined();

    const c = store.scene.circles[r.circleId as string];
    expect(c).toBeDefined();
    expect(c.centerPointId).toBe(centerRes.pointId);
    expect(c.radius).toBeCloseTo(5, 3);
    expect(c.radiusExpr).toBe("5.000");
  });

  it("FR4.4 删除点时一并删除依赖的线段和圆", () => {
    const store = useGeometryStore();

    const p1 = store.addPointAtWorldPosition(0, 0);
    const p2 = store.addPointAtWorldPosition(1, 0);
    const p3 = store.addPointAtWorldPosition(0, 1);

    const segRes = store.addSegmentBetweenPoints(
      p1.pointId as string,
      p2.pointId as string
    );
    const circleRes = store.addCircleFromPoints(
      p1.pointId as string,
      p3.pointId as string
    );

    const segId = segRes.segmentId as string;
    const circleId = circleRes.circleId as string;

    expect(store.scene.points[p1.pointId as string]).toBeDefined();
    expect(store.scene.segments[segId]).toBeDefined();
    expect(store.scene.circles[circleId]).toBeDefined();

    const del = store.deleteElementById(p1.pointId as string);
    expect(del.ok).toBe(true);

    expect(store.scene.points[p1.pointId as string]).toBeUndefined();
    expect(store.scene.segments[segId]).toBeUndefined();
    expect(store.scene.circles[circleId]).toBeUndefined();

    expect(store.scene.points[p2.pointId as string]).toBeDefined();
    expect(store.scene.points[p3.pointId as string]).toBeDefined();
  });

  it("FR4.4 单独删除线段或圆", () => {
    const store = useGeometryStore();

    const p1 = store.addPointAtWorldPosition(0, 0);
    const p2 = store.addPointAtWorldPosition(1, 0);

    const segRes = store.addSegmentBetweenPoints(
      p1.pointId as string,
      p2.pointId as string
    );
    const circleRes = store.addCircleFromPoints(
      p1.pointId as string,
      p2.pointId as string
    );

    const segId = segRes.segmentId as string;
    const circleId = circleRes.circleId as string;

    const delSeg = store.deleteElementById(segId);
    expect(delSeg.ok).toBe(true);
    expect(store.scene.segments[segId]).toBeUndefined();

    const delCircle = store.deleteElementById(circleId);
    expect(delCircle.ok).toBe(true);
    expect(store.scene.circles[circleId]).toBeUndefined();

    expect(store.scene.points[p1.pointId as string]).toBeDefined();
    expect(store.scene.points[p2.pointId as string]).toBeDefined();
  });
});
