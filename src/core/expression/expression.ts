// src/core/expression/expression.ts

export type EvalContext = Record<string, number>;

export class ExpressionError extends Error {
  public readonly expression: string;

  constructor(message: string, expression: string) {
    super(message);
    this.name = 'ExpressionError';
    this.expression = expression;
  }
}

/**
 * 解析后的表达式包装类型
 */
export interface ParsedExpression {
  /** 原始表达式字符串 */
  readonly source: string;
  /** 传入变量上下文，返回数值 */
  evaluate(context?: EvalContext): number;
}

/**
 * 基本安全检查：
 * - 不允许空表达式
 * - 只允许数字/字母/运算符/括号/下划线/空白/逗号/点
 * - 禁止明显危险标识符（alert/eval/window/document/globalThis 等）
 */
function validateExpression(expr: string): void {
  const trimmed = expr.trim();
  if (!trimmed) {
    throw new ExpressionError('表达式为空，请输入一个有效的数学表达式。', expr);
  }

  const validChars = /^[0-9+\-*/^().,_a-zA-Z\s]+$/;
  if (!validChars.test(trimmed)) {
    throw new ExpressionError(
      '表达式包含不支持的字符，只允许数字、字母、加减乘除、幂(^)、括号和逗号。',
      expr
    );
  }

  const forbiddenPatterns = [
    /\balert\b/i,
    /\beval\b/i,
    /\bFunction\b/,
    /\bconstructor\b/,
    /\bwindow\b/i,
    /\bdocument\b/i,
    /\bglobalThis\b/,
    /__proto__/,
  ];

  if (forbiddenPatterns.some((re) => re.test(trimmed))) {
    throw new ExpressionError('表达式包含不安全的标识符。', expr);
  }
}

/**
 * 将用户表达式转换为 JS 可执行形式：
 * - ^  替换为 **
 */
function transformToJsExpression(expr: string): string {
  return expr.replace(/\^/g, '**');
}

/**
 * 编译表达式为可求值函数
 *
 * 设计要点：
 * - 不使用 "use strict";，否则无法使用 with
 * - 用一个 scope 对象承载上下文变量 + Math 函数/常量
 * - 通过 with(scope) { return (表达式); } 求值
 * - 所有报错统一包装成 ExpressionError
 */
function compileExpression(expr: string): (context?: EvalContext) => number {
  validateExpression(expr);
  const jsExpr = transformToJsExpression(expr);

  const fnBody = `
    const ctx = arguments[0] || {};
    const scope = Object.create(null);

    // 将上下文变量复制到作用域中
    for (const key in ctx) {
      if (Object.prototype.hasOwnProperty.call(ctx, key)) {
        scope[key] = ctx[key];
      }
    }

    // 注入数学常量和函数
    scope.pi = Math.PI;
    scope.e = Math.E;
    scope.sqrt = Math.sqrt;
    scope.sin = Math.sin;
    scope.cos = Math.cos;
    scope.tan = Math.tan;
    scope.abs = Math.abs;
    scope.max = Math.max;
    scope.min = Math.min;
    scope.pow = Math.pow;
    scope.log = Math.log;
    scope.exp = Math.exp;
    scope.floor = Math.floor;
    scope.ceil = Math.ceil;
    scope.round = Math.round;

    // 在 scope 作用域下执行表达式
    with (scope) {
      return (${jsExpr});
    }
  `;

  let fn: (context?: EvalContext) => number;

  try {
    // eslint-disable-next-line no-new-func
    fn = new Function(fnBody) as (context?: EvalContext) => number;
  } catch (err: any) {
    // 这里捕获的是“语法错误”（例如 1+ / (1+2 这种）
    throw new ExpressionError(
      `表达式解析/编译出错：${err?.message ?? '未知错误'}`,
      expr
    );
  }

  return (context?: EvalContext) => {
    try {
      const value = fn(context);
      if (typeof value !== 'number' || Number.isNaN(value)) {
        throw new ExpressionError(
          '表达式没有计算出有效数值，请检查是否有除零或非法运算。',
          expr
        );
      }
      return value;
    } catch (err: any) {
      if (err instanceof ExpressionError) {
        throw err;
      }
      throw new ExpressionError(
        `表达式解析/计算出错：${err?.message ?? '未知错误'}`,
        expr
      );
    }
  };
}

/**
 * 对外主入口：解析表达式
 */
export function parseExpression(source: string): ParsedExpression {
  const evaluator = compileExpression(source);
  return {
    source,
    evaluate(context?: EvalContext): number {
      return evaluator(context);
    },
  };
}
