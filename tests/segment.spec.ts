/// <reference types="vitest" />

// tests/segment.spec.ts
import { describe, it, expect } from 'vitest';
import { createSegment, computeSegmentLength } from '../src/core/geometry/segment';
import { createPoint } from '../src/core/geometry/point';
import type { PointPrimitive } from '../src/core/geometry/geometry-types';

describe('Segment Primitive (FR1.2)', () => {
  it('creates segment with different start and end point ids', () => {
    const seg = createSegment({
      startPointId: 'p1',
      endPointId: 'p2',
    });

    // 类型和 id 字段
    expect(seg.type).toBe('segment');
    expect(seg.startPointId).toBe('p1');
    expect(seg.endPointId).toBe('p2');

    expect(typeof seg.id).toBe('string');
    expect(seg.id.length).toBeGreaterThan(0);
  });

  it('throws when startPointId and endPointId are the same', () => {
    expect(() =>
      createSegment({
        startPointId: 'p1',
        endPointId: 'p1',
      })
    ).toThrow(); // 不强依赖具体报错文案，只要抛错即可
  });

  it('computes length correctly from point map (3-4-5 triangle)', () => {
    // 创建两个点：A(0, 0), B(3, 4)
    const p1 = createPoint({ xExpr: '0', yExpr: '0' });
    const p2 = createPoint({ xExpr: '3', yExpr: '4' });

    const seg = createSegment({
      startPointId: p1.id,
      endPointId: p2.id,
    });

    const pointsById: Record<string, PointPrimitive> = {
      [p1.id]: p1,
      [p2.id]: p2,
    };

    const length = computeSegmentLength(seg, pointsById);

    // 经典 3-4-5 直角三角形
    expect(length).toBeCloseTo(5, 12);
  });

  it('throws when one of the endpoint ids is missing in the point map', () => {
    const p1 = createPoint({ xExpr: '0', yExpr: '0' });
    const seg = createSegment({
      startPointId: p1.id,
      endPointId: 'missing',
    });

    const pointsById: Record<string, PointPrimitive> = {
      [p1.id]: p1,
      // 故意不放 missing 这个点
    };

    expect(() => computeSegmentLength(seg, pointsById)).toThrow();
  });
});
