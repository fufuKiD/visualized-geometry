// tests/expression.spec.ts
import { describe, it, expect } from 'vitest';
import {
  parseExpression,
  ExpressionError,
} from '../src/core/expression/expression';

describe('Expression Parsing (FR2)', () => {
  it('evaluates basic arithmetic', () => {
    const expr = parseExpression('1 + 2 * 3');
    expect(expr.evaluate()).toBe(7);

    const expr2 = parseExpression('(1 + 2) * 3');
    expect(expr2.evaluate()).toBe(9);
  });

  it('supports power operator ^', () => {
    const expr = parseExpression('2^3');
    expect(expr.evaluate()).toBe(8);

    const expr2 = parseExpression('2^(1+2)');
    expect(expr2.evaluate()).toBe(8);
  });

  it('supports pi and e constants', () => {
    const exprPi = parseExpression('pi');
    expect(exprPi.evaluate()).toBeCloseTo(Math.PI, 12);

    const exprE = parseExpression('e');
    expect(exprE.evaluate()).toBeCloseTo(Math.E, 12);
  });

  it('supports Math functions (e.g. sqrt)', () => {
    const expr = parseExpression('sqrt(4)');
    expect(expr.evaluate()).toBe(2);

    const expr2 = parseExpression('sqrt(2) * pi');
    expect(expr2.evaluate()).toBeCloseTo(Math.sqrt(2) * Math.PI, 12);
  });

  it('supports variables from context', () => {
    const expr = parseExpression('x + y * 2');
    expect(expr.evaluate({ x: 1, y: 3 })).toBe(7);

    const expr2 = parseExpression('a^2 + b^2');
    expect(expr2.evaluate({ a: 3, b: 4 })).toBe(25);
  });

  it('treats missing context as empty object', () => {
    const expr = parseExpression('1 + 2');
    expect(expr.evaluate()).toBe(3);
  });

  it('handles whitespace and formatting', () => {
    const expr = parseExpression('   1   +   2  *  3   ');
    expect(expr.evaluate()).toBe(7);

    const expr2 = parseExpression('\n  ( 1 + 2 )  *  3  \n');
    expect(expr2.evaluate()).toBe(9);
  });

  it('throws ExpressionError on empty expression', () => {
    expect(() => parseExpression('   ')).toThrow(ExpressionError);
  });

  it('throws ExpressionError on invalid characters', () => {
    // 包含 () 以外的危险字符，比如分号、尖括号等
    expect(() => parseExpression('1 + alert(1)')).toThrow(ExpressionError);
    expect(() => parseExpression('1 + 2; 3')).toThrow(ExpressionError);
    expect(() => parseExpression('<script>1+2</script>')).toThrow(
      ExpressionError,
    );
  });

  it('throws ExpressionError on syntax error (incomplete expression)', () => {
    expect(() => parseExpression('1 +')).toThrow(ExpressionError);
    expect(() => parseExpression('(1 + 2')).toThrow(ExpressionError);
  });

  it('rejects disallowed functions and assignments', () => {
    expect(() => parseExpression('alert(1)')).toThrow(ExpressionError);
    expect(() => parseExpression('x = 1')).toThrow(ExpressionError);
  });

  it('throws ExpressionError when result is NaN', () => {
    const expr = parseExpression('0 / 0'); // 你的实现会在 evaluate 时检查 NaN
    expect(() => expr.evaluate()).toThrow(ExpressionError);
  });

  it('preserves source string in ParsedExpression', () => {
    const source = '1 + 2 * 3';
    const expr = parseExpression(source);
    expect(expr.source).toBe(source);
  });
});
