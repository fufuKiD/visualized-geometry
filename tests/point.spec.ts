/// <reference types="vitest" />

// tests/point.spec.ts
import { describe, it, expect } from 'vitest';
import { createPoint, updatePointCoordinates } from '../src/core/geometry/point';
import { ExpressionError } from '../src/core/expression/expression';

describe('Point Primitive (FR1.1)', () => {
  it('creates point with numeric coordinates', () => {
    const p = createPoint({ xExpr: '1', yExpr: '2' });

    expect(p.type).toBe('point');
    expect(p.x).toBe(1);
    expect(p.y).toBe(2);

    expect(typeof p.id).toBe('string');
    expect(p.id.length).toBeGreaterThan(0);
  });

  it('creates point with expression coordinates', () => {
    const p = createPoint({ xExpr: '1 + 2', yExpr: 'sqrt(4)' });

    expect(p.xExpr).toBe('1 + 2');
    expect(p.yExpr).toBe('sqrt(4)');

    expect(p.x).toBe(3);
    expect(p.y).toBe(2);
  });

  it('creates point with coordinates depending on context variables', () => {
    const p = createPoint(
      { xExpr: 'a', yExpr: 'b * 2' },
      { a: 1, b: 3 }
    );

    expect(p.x).toBe(1);
    expect(p.y).toBe(6);
  });

  it('uses provided id and label when given', () => {
    const p = createPoint(
      { id: 'pt_custom', label: 'A', xExpr: '0', yExpr: '0' }
    );

    expect(p.id).toBe('pt_custom');
    expect(p.label).toBe('A');
  });

  it('throws ExpressionError when x expression is invalid', () => {
    expect(() =>
      createPoint({ xExpr: '1 + alert(1)', yExpr: '0' })
    ).toThrow(ExpressionError);
  });

  it('throws ExpressionError when y expression is invalid', () => {
    expect(() =>
      createPoint({ xExpr: '0', yExpr: 'sqrt("abc")' })
    ).toThrow(ExpressionError);
  });

  it('re-evaluates coordinates when context changes via updatePointCoordinates', () => {
    const p1 = createPoint(
      { xExpr: 't', yExpr: 't^2' },
      { t: 2 }
    );

    expect(p1.x).toBe(2);
    expect(p1.y).toBe(4);

    const p2 = updatePointCoordinates(p1, { t: 3 });

    expect(p2).not.toBe(p1);
    expect(p2.id).toBe(p1.id);
    expect(p2.xExpr).toBe(p1.xExpr);
    expect(p2.yExpr).toBe(p1.yExpr);

    expect(p2.x).toBe(3);
    expect(p2.y).toBe(9);
  });

  it('can produce Infinity when context causes division by zero', () => {
    const p1 = createPoint(
      { xExpr: 't', yExpr: '1 / t' },
      { t: 1 }
    );

    expect(p1.y).toBe(1);

    const p2 = updatePointCoordinates(p1, { t: 0 });
    expect(p2.y).toBe(Infinity);
  });
});
