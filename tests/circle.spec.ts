// tests/circle.spec.ts
import { describe, it, expect } from 'vitest';
import { createCircle } from '../src/core/geometry/circle';

describe('Circle Primitive (FR1.3)', () => {
  it('creates circle with center point id and radius expression', () => {
    const circle = createCircle({
      centerPointId: 'p_center',
      radiusExpr: '5',
    });

    expect(circle.type).toBe('circle');
    expect(circle.centerPointId).toBe('p_center');
    expect(circle.radiusExpr).toBe('5');

    // 半径是表达式求值结果
    expect(circle.radius).toBe(5);

    // 自动生成 id
    expect(circle.id).toBeDefined();
    expect(circle.id.startsWith('cir_')).toBe(true);
  });

  it('keeps the provided id when id is given', () => {
    const circle = createCircle({
      id: 'circle_custom_1',
      centerPointId: 'p_center',
      radiusExpr: '5',
    });

    expect(circle.id).toBe('circle_custom_1');
  });

  it('evaluates numeric radius expression correctly', () => {
    const circle = createCircle({
      centerPointId: 'p_center',
      radiusExpr: '3 + 4',
    });

    // 集成测试一下表达式引擎：3 + 4 => 7
    expect(circle.radius).toBe(7);
  });

  it('throws when radius is not positive', () => {
    // 半径为 0
    expect(() =>
      createCircle({
        centerPointId: 'p_center',
        radiusExpr: '0',
      }),
    ).toThrowError('圆的半径必须为正数。');

    // 半径为负数
    expect(() =>
      createCircle({
        centerPointId: 'p_center',
        radiusExpr: '-2',
      }),
    ).toThrowError('圆的半径必须为正数。');
  });
});
