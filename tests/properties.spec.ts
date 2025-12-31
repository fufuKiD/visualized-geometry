// tests/properties.spec.ts
import { describe, it, expect } from "vitest";

import { createPoint } from "../src/core/geometry/point";
import { createSegment } from "../src/core/geometry/segment";
import { createCircle } from "../src/core/geometry/circle";
import { createComposite } from "../src/core/geometry/composite";

import type { GeometryScene } from "../src/core/geometry/types";

import {
  computePointProperties,
  computeSegmentProperties,
  computeCircleProperties,
  computeCompositeProperties,
  distanceBetween,
  computePolygonArea,
} from "../src/core/geometry/properties";

// 浮点比较工具：避免因为精度误差导致测试偶发失败
function almostEqual(a: number, b: number, eps = 1e-6): boolean {
  return Math.abs(a - b) < eps;
}

// 创建一个空场景的帮助函数
function createEmptyScene(): GeometryScene {
  return {
    points: {},
    segments: {},
    circles: {},
    relations: {},
    composites: {},
  };
}

describe("Geometry properties (FR5)", () => {
  it("FR5.1 - 点属性：返回数值坐标", () => {
    const p = createPoint({ xExpr: "3.5", yExpr: "-2" });

    const props = computePointProperties(p);

    expect(props.x).toBeCloseTo(3.5);
    expect(props.y).toBeCloseTo(-2);
  });

  it("工具函数 distanceBetween - 经典 3-4-5 三角形", () => {
    const a = { x: 0, y: 0 };
    const b = { x: 3, y: 4 };

    const d = distanceBetween(a, b);

    expect(almostEqual(d, 5)).toBe(true);
  });

  it("FR5.2 - 线段属性：水平线段长度与角度", () => {
    const scene = createEmptyScene();

    const p1 = createPoint({ xExpr: "0", yExpr: "0" });
    const p2 = createPoint({ xExpr: "5", yExpr: "0" });
    scene.points[p1.id] = p1;
    scene.points[p2.id] = p2;

    const seg = createSegment({
      startPointId: p1.id,
      endPointId: p2.id,
    });
    scene.segments[seg.id] = seg;

    const props = computeSegmentProperties(seg, scene);

    expect(almostEqual(props.length, 5)).toBe(true);
    expect(almostEqual(props.angleRad, 0)).toBe(true);
    expect(almostEqual(props.angleDeg, 0)).toBe(true);
  });

  it("FR5.2 - 线段属性：竖直线段长度与角度", () => {
    const scene = createEmptyScene();

    const p1 = createPoint({ xExpr: "0", yExpr: "0" });
    const p2 = createPoint({ xExpr: "0", yExpr: "2" });
    scene.points[p1.id] = p1;
    scene.points[p2.id] = p2;

    const seg = createSegment({
      startPointId: p1.id,
      endPointId: p2.id,
    });
    scene.segments[seg.id] = seg;

    const props = computeSegmentProperties(seg, scene);

    expect(almostEqual(props.length, 2)).toBe(true);
    expect(almostEqual(props.angleRad, Math.PI / 2)).toBe(true);
    expect(almostEqual(props.angleDeg, 90)).toBe(true);
  });

  it("FR5.3 - 圆属性：半径、周长、面积", () => {
    const circle = createCircle({
      centerPointId: "p_center",
      radiusExpr: "2",
    });

    const props = computeCircleProperties(circle);

    expect(almostEqual(props.radius, 2)).toBe(true);
    expect(almostEqual(props.circumference, 2 * Math.PI * 2)).toBe(true);
    expect(almostEqual(props.area, Math.PI * 4)).toBe(true);
  });

  it("FR5.3 - 圆属性：即便 radius 为负也会被取绝对值", () => {
    // 强行模拟一个 radius 为负数的 CirclePrimitive
    const badCircle = {
      ...createCircle({
        centerPointId: "p_center",
        radiusExpr: "3",
      }),
      radius: -3,
    };

    const props = computeCircleProperties(badCircle);

    expect(almostEqual(props.radius, 3)).toBe(true);
    expect(almostEqual(props.circumference, 2 * Math.PI * 3)).toBe(true);
    expect(almostEqual(props.area, Math.PI * 9)).toBe(true);
  });

  it("工具函数 computePolygonArea - 3-4-5 直角三角形面积为 6", () => {
    const pts = [
      { x: 0, y: 0 },
      { x: 3, y: 0 },
      { x: 3, y: 4 },
    ];

    const area = computePolygonArea(pts);

    expect(almostEqual(area, 6)).toBe(true);
  });

  it("FR5.4 - 组合图形（三角形）的边集、周长与面积", () => {
    const scene = createEmptyScene();

    // 3-4-5 直角三角形的三个点
    const pa = createPoint({ xExpr: "0", yExpr: "0" });
    const pb = createPoint({ xExpr: "3", yExpr: "0" });
    const pc = createPoint({ xExpr: "3", yExpr: "4" });

    scene.points[pa.id] = pa;
    scene.points[pb.id] = pb;
    scene.points[pc.id] = pc;

    // 三条边：AB, BC, CA
    const segAB = createSegment({
      startPointId: pa.id,
      endPointId: pb.id,
    });
    const segBC = createSegment({
      startPointId: pb.id,
      endPointId: pc.id,
    });
    const segCA = createSegment({
      startPointId: pc.id,
      endPointId: pa.id,
    });

    scene.segments[segAB.id] = segAB;
    scene.segments[segBC.id] = segBC;
    scene.segments[segCA.id] = segCA;

    // 组合图形：children 中按边界顺序放三条线段
    const triangle = createComposite({
      children: [segAB.id, segBC.id, segCA.id],
      templateKey: "triangle",
    });
    scene.composites[triangle.id] = triangle;

    const props = computeCompositeProperties(triangle, scene);

    // 边集长度应该为 3
    expect(props.edges.length).toBe(3);

    // 单独断言三条边的长度（不要求顺序，但这里顺序和 children 一致）
    const lengths = props.edges.map((e) => e.length).sort((a, b) => a - b);
    expect(almostEqual(lengths[0], 3)).toBe(true);
    expect(almostEqual(lengths[1], 4)).toBe(true);
    expect(almostEqual(lengths[2], 5)).toBe(true);

    // 周长：3 + 4 + 5 = 12
    expect(almostEqual(props.perimeter, 12)).toBe(true);

    // 面积：6
    expect(almostEqual(props.area, 6)).toBe(true);
  });

  it("FR5.4 - 组合图形内角按顺时针输出", () => {
    const scene = createEmptyScene();

    const pa = createPoint({ xExpr: "0", yExpr: "0" });
    const pb = createPoint({ xExpr: "3", yExpr: "0" });
    const pc = createPoint({ xExpr: "3", yExpr: "4" });

    scene.points[pa.id] = pa;
    scene.points[pb.id] = pb;
    scene.points[pc.id] = pc;

    const segAB = createSegment({ startPointId: pa.id, endPointId: pb.id });
    const segBC = createSegment({ startPointId: pb.id, endPointId: pc.id });
    const segCA = createSegment({ startPointId: pc.id, endPointId: pa.id });

    scene.segments[segAB.id] = segAB;
    scene.segments[segBC.id] = segBC;
    scene.segments[segCA.id] = segCA;

    const triangle = createComposite({ children: [segAB.id, segBC.id, segCA.id] });
    scene.composites[triangle.id] = triangle;

    const props = computeCompositeProperties(triangle, scene);

    expect(props.angles.length).toBe(3);

    const angleSum = props.angles.reduce((sum, a) => sum + a.angleDeg, 0);
    expect(almostEqual(angleSum, 180)).toBe(true);

    const rightAngle = props.angles.find((a) => almostEqual(a.angleDeg, 90));
    expect(rightAngle).toBeTruthy();
  });
});
