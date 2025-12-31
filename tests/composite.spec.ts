// tests/composite.spec.ts
import { describe, it, expect, beforeEach } from 'vitest';
import { createComposite } from '../src/core/geometry/composite';
import { setActivePinia, createPinia } from 'pinia';
import { useGeometryStore } from '@/stores/geometry';

describe('Composite Shape (FR1.4)', () => {
  it('creates composite shape with children and optional templateKey', () => {
    const composite = createComposite({
      children: ['p1', 's1', 'c1'],
      templateKey: 'right_triangle',
    });

    expect(composite.type).toBe('composite');
    expect(composite.children).toEqual(['p1', 's1', 'c1']);
    expect(composite.templateKey).toBe('right_triangle');

    // 自动生成 id
    expect(composite.id).toBeDefined();
    expect(composite.id.startsWith('cmp_')).toBe(true);
  });

  it('keeps the provided id when id is given', () => {
    const composite = createComposite({
      id: 'cmp_custom_1',
      children: ['p1', 's1'],
    });

    expect(composite.id).toBe('cmp_custom_1');
  });

  it('throws when children list is empty', () => {
    expect(() =>
      createComposite({
        children: [],
      }),
    ).toThrowError('组合图形的子实体列表不能为空。');
  });

  it('throws when children is not provided', () => {
    // @ts-expect-error 测试运行时行为
    expect(() => createComposite({})).toThrowError(
      '组合图形的子实体列表不能为空。',
    );
  });

  describe('组合模板创建（store）', () => {
    beforeEach(() => {
      setActivePinia(createPinia());
    });

    it('创建三角形模板', () => {
      const store = useGeometryStore();
      const res = store.createCompositeFromTemplate('right_triangle');
      expect(res.ok).toBe(true);
      expect(res.id).toBeDefined();

      const cmp = store.scene.composites[res.id as string];
      expect(cmp).toBeDefined();
      expect(cmp.templateKey).toBe('right_triangle');
      expect(cmp.children.length).toBe(6);
      expect(cmp.ownsPoints).toBe(true);
      expect(Object.keys(store.scene.points).length).toBe(3);
      expect(Object.keys(store.scene.segments).length).toBe(3);
    });

    it('创建矩形模板', () => {
      const store = useGeometryStore();
      const res = store.createCompositeFromTemplate('rectangle');
      expect(res.ok).toBe(true);
      const cmp = store.scene.composites[res.id as string];
      expect(cmp.templateKey).toBe('rectangle');
      expect(cmp.children.length).toBe(8);
      expect(Object.keys(store.scene.points).length).toBe(4);
      expect(Object.keys(store.scene.segments).length).toBe(4);
    });

    it('矩形模板支持宽高参数', () => {
      const store = useGeometryStore();
      const res = store.createCompositeFromTemplate('rectangle', { width: 10, height: 2 });
      expect(res.ok).toBe(true);

      const points = Object.values(store.scene.points);
      const xs = points.map((p) => p.x);
      const ys = points.map((p) => p.y);
      expect(Math.min(...xs)).toBeCloseTo(-5);
      expect(Math.max(...xs)).toBeCloseTo(5);
      expect(Math.min(...ys)).toBeCloseTo(-1);
      expect(Math.max(...ys)).toBeCloseTo(1);

      const cmp = store.scene.composites[res.id as string];
      expect(cmp.templateParams?.width).toBe(10);
      expect(cmp.templateParams?.height).toBe(2);
    });

    it('创建等边三角形模板', () => {
      const store = useGeometryStore();
      const res = store.createCompositeFromTemplate('equilateral_triangle');
      expect(res.ok).toBe(true);

      const cmp = store.scene.composites[res.id as string];
      expect(cmp.templateKey).toBe('equilateral_triangle');
      expect(cmp.children.length).toBe(6);
      expect(Object.keys(store.scene.points).length).toBe(3);
    });

    it('创建等腰梯形模板', () => {
      const store = useGeometryStore();
      const res = store.createCompositeFromTemplate('trapezoid_isosceles');
      expect(res.ok).toBe(true);

      const cmp = store.scene.composites[res.id as string];
      expect(cmp.templateKey).toBe('trapezoid_isosceles');
      expect(cmp.children.length).toBe(8);
      expect(Object.keys(store.scene.segments).length).toBe(4);
    });

    it('直角梯形模板支持参数', () => {
      const store = useGeometryStore();
      const res = store.createCompositeFromTemplate('trapezoid_right', {
        base: 6,
        top: 2,
        height: 3,
      });
      expect(res.ok).toBe(true);

      const points = Object.values(store.scene.points);
      const xs = points.map((p) => p.x);
      const ys = points.map((p) => p.y);
      expect(Math.min(...xs)).toBeCloseTo(-3);
      expect(Math.max(...xs)).toBeCloseTo(3);
      expect(Math.min(...ys)).toBeCloseTo(-1.5);
      expect(Math.max(...ys)).toBeCloseTo(1.5);
    });

    it('两边一角三角形模板', () => {
      const store = useGeometryStore();
      const res = store.createCompositeFromTemplate('triangle_2s1a', {
        sideA: 4,
        sideB: 3,
        angleDeg: 60,
      });

      expect(res.ok).toBe(true);
      const pts = Object.values(store.scene.points);
      expect(pts.length).toBe(3);
      const p0 = pts.find((p) => p.x === 0 && p.y === 0);
      expect(p0).toBeTruthy();
      const maxX = Math.max(...pts.map((p) => p.x));
      expect(maxX).toBeCloseTo(4);
      const maxY = Math.max(...pts.map((p) => p.y));
      expect(maxY).toBeGreaterThan(2.5);
    });

    it('圆 + 弦模板创建', () => {
      const store = useGeometryStore();
      const res = store.createCompositeFromTemplate('circle_chord', {
        radius: 3,
        chord: 4,
      });
      expect(res.ok).toBe(true);

      expect(Object.keys(store.scene.circles).length).toBe(1);
      expect(Object.keys(store.scene.segments).length).toBe(3);
      expect(Object.keys(store.scene.points).length).toBe(4);

      const circleId = Object.keys(store.scene.circles)[0];
      const circle = store.scene.circles[circleId];
      expect(circle.radius).toBeCloseTo(3);
    });

    it('圆 + 切线模板创建并写入切线关系', () => {
      const store = useGeometryStore();
      const res = store.createCompositeFromTemplate('circle_tangent', {
        radius: 2,
        tangentLength: 4,
      });

      expect(res.ok).toBe(true);
      expect(Object.keys(store.scene.circles).length).toBe(1);
      expect(Object.keys(store.scene.segments).length).toBe(3);

      const tangentRelations = Object.values(store.scene.relations).filter(
        (r) => r.relationType === 'tangent'
      );
      expect(tangentRelations.length).toBeGreaterThanOrEqual(1);
    });

    it('通过自定义点序列创建组合图形', () => {
      const store = useGeometryStore();
      const res = store.createCompositeFromPoints([
        { x: -2, y: 0 },
        { x: 2, y: 0 },
        { x: 2, y: 2 },
        { x: -1, y: 2 },
      ], 'custom_polygon');

      expect(res.ok).toBe(true);
      const cmp = store.scene.composites[res.id as string];
      expect(cmp.children.length).toBe(8);
      expect(cmp.ownsPoints).toBe(true);
      expect(Object.keys(store.scene.points).length).toBe(4);
      expect(Object.keys(store.scene.segments).length).toBe(4);
    });

    it('自定义点序列不足三个点时返回错误', () => {
      const store = useGeometryStore();
      const res = store.createCompositeFromPoints([{ x: 0, y: 0 }, { x: 1, y: 1 }]);
      expect(res.ok).toBe(false);
      expect(res.message).toContain('至少需要 3 个点');
    });

    it('组合派生的确定性关系会写入 relations 并标记来源', () => {
      const store = useGeometryStore();
      store.clearAll();
      const res = store.createCompositeFromTemplate('square', { side: 2 });
      expect(res.ok).toBe(true);

      const rels = Object.values(store.scene.relations);
      const compositeRels = rels.filter((r: any) => r.source === 'deterministic-composite');

      expect(compositeRels.length).toBeGreaterThan(0);
      expect(compositeRels.some((r: any) => r.relationType === 'equal_length')).toBe(true);
      expect(
        compositeRels.some(
          (r: any) => r.relationType === 'parallel' || r.relationType === 'perpendicular'
        )
      ).toBe(true);
      expect(compositeRels.every((r: any) => r.compositeId === res.id)).toBe(true);
    });
  });
});
