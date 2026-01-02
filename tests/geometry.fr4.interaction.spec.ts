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

  it("交叉线段自动创建交点且不会重复", () => {
    const store = useGeometryStore();

    const a = store.addPointAtWorldPosition(0, 0).pointId as string;
    const b = store.addPointAtWorldPosition(2, 0).pointId as string;
    const c = store.addPointAtWorldPosition(1, -1).pointId as string;
    const d = store.addPointAtWorldPosition(1, 1).pointId as string;

    store.addSegmentBetweenPoints(a, b);
    store.addSegmentBetweenPoints(c, d);

    const intersections = Object.values(store.scene.points).filter(
      (p) => Math.abs(p.x - 1) < 1e-6 && Math.abs(p.y) < 1e-6
    );

    expect(intersections.length).toBe(1);
  });

  it("自动交点在不再相交时会被清理", () => {
    const store = useGeometryStore();

    const a = store.addPointAtWorldPosition(-1, 0).pointId as string;
    const b = store.addPointAtWorldPosition(1, 0).pointId as string;
    const c = store.addPointAtWorldPosition(0, -1).pointId as string;
    const d = store.addPointAtWorldPosition(0, 1).pointId as string;

    store.addSegmentBetweenPoints(a, b);
    store.addSegmentBetweenPoints(c, d);

    const interBefore = Object.values(store.scene.points).filter(
      (p) => Math.abs(p.x) < 1e-6 && Math.abs(p.y) < 1e-6
    );
    expect(interBefore.length).toBe(1);
    const interId = interBefore[0].id;
    expect(store.autoIntersectionPointIds.has(interId)).toBe(true);

    // 将竖线整体平移到 x=2，使其不再与水平线相交
    store.updatePointPosition(c, 2, -1);
    store.updatePointPosition(d, 2, 1);
    store.recomputeDeterministicRelations();

    const interAfter = Object.values(store.scene.points).filter(
      (p) => Math.abs(p.x) < 1e-6 && Math.abs(p.y) < 1e-6
    );
    expect(interAfter.length).toBe(0);
    expect(store.autoIntersectionPointIds.has(interId)).toBe(false);
  });

  it("点重命名需唯一且可更新默认线段标签", () => {
    const store = useGeometryStore();

    const a = store.addPointAtWorldPosition(0, 0).pointId as string;
    const b = store.addPointAtWorldPosition(1, 0).pointId as string;

    const renameOk = store.renamePoint(a, "M");
    expect(renameOk.ok).toBe(true);
    expect(store.scene.points[a].label).toBe("M");

    const seg = store.addSegmentBetweenPoints(a, b);
    expect(seg.ok).toBe(true);
    const segId = seg.segmentId as string;
    expect(store.scene.segments[segId].label).toBe("M" + (store.scene.points[b].label ?? "P"));

    const renameFail = store.renamePoint(b, "M");
    expect(renameFail.ok).toBe(false);
  });

  it("线段与圆相交自动生成交点", () => {
    const store = useGeometryStore();

    const center = store.addPointAtWorldPosition(0, 0).pointId as string;
    const radiusPt = store.addPointAtWorldPosition(1, 0).pointId as string;
    const c = store.addCircleFromPoints(center, radiusPt);
    expect(c.ok).toBe(true);

    const a = store.addPointAtWorldPosition(-2, 0).pointId as string;
    const b = store.addPointAtWorldPosition(2, 0).pointId as string;
    const seg = store.addSegmentBetweenPoints(a, b);
    expect(seg.ok).toBe(true);

    const hits = Object.values(store.scene.points).filter(
      (p) => Math.abs(p.y) < 1e-6 && Math.abs(Math.abs(p.x) - 1) < 1e-6
    );
    expect(hits.length).toBe(2);
  });

  it("圆与圆相交自动生成交点", () => {
    const store = useGeometryStore();

    const c1 = store.addPointAtWorldPosition(0, 0).pointId as string;
    const r1 = store.addPointAtWorldPosition(2, 0).pointId as string;
    const c2 = store.addPointAtWorldPosition(2, 0).pointId as string;
    const r2 = store.addPointAtWorldPosition(4, 0).pointId as string;

    const circle1 = store.addCircleFromPoints(c1, r1);
    const circle2 = store.addCircleFromPoints(c2, r2);
    expect(circle1.ok && circle2.ok).toBe(true);

    const hits = Object.values(store.scene.points).filter((p) => {
      const onVertical = Math.abs(p.x - 1) < 1e-6;
      const onY = Math.abs(Math.abs(p.y) - Math.sqrt(3)) < 1e-6;
      return onVertical && onY;
    });

    expect(hits.length).toBe(2);
  });
});
