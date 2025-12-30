// src/core/expression/expression.ts

import { create, all, type MathNode } from "mathjs";

export type EvalContext = Record<string, number>;

export class ExpressionError extends Error {
  public readonly expression: string;

  constructor(message: string, expression: string) {
    super(message);
    this.name = "ExpressionError";
    this.expression = expression;
  }
}

/**
 * 解析后的表达式包装类型
 */
export interface ParsedExpression {
  readonly source: string;
  evaluate(context?: EvalContext): number;
}

const math = create(all, {});

const ALLOWED_FUNCTIONS = new Set([
  "sqrt",
  "sin",
  "cos",
  "tan",
  "abs",
  "max",
  "min",
  "pow",
  "log",
  "exp",
  "floor",
  "ceil",
  "round",
]);

const FORBIDDEN_SYMBOLS = new Set([
  "alert",
  "eval",
  "Function",
  "constructor",
  "window",
  "document",
  "globalThis",
  "__proto__",
]);

const ALLOWED_CONSTANTS = new Set(["pi", "e"]);

function basicValidate(expr: string) {
  const trimmed = expr.trim();
  if (!trimmed) {
    throw new ExpressionError("表达式为空，请输入一个有效的数学表达式。", expr);
  }

  const validChars = /^[0-9+\-*/^().,_a-zA-Z\s]+$/;
  if (!validChars.test(trimmed)) {
    throw new ExpressionError("表达式包含不支持的字符", expr);
  }
}

function validateNode(node: MathNode): void {
  if (math.isConstantNode(node)) return;

  if (math.isSymbolNode(node)) {
    const name = node.name;
    const valid = /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(name);
    if (!valid || FORBIDDEN_SYMBOLS.has(name)) {
      throw new ExpressionError("表达式包含不支持的标识符", node.toString());
    }
    return;
  }

  if (math.isOperatorNode(node)) {
    node.args.forEach(validateNode);
    return;
  }

  if (math.isParenthesisNode(node)) {
    validateNode(node.content);
    return;
  }

  if (math.isFunctionNode(node)) {
    if (!ALLOWED_FUNCTIONS.has(node.name)) {
      throw new ExpressionError(`不支持的函数: ${node.name}`, node.toString());
    }
    node.args.forEach(validateNode);
    return;
  }

  const anyNode = node as any;
  if (Array.isArray(anyNode?.args)) {
    anyNode.args.forEach((child: MathNode) => validateNode(child));
    return;
  }
  if (anyNode?.content) {
    validateNode(anyNode.content as MathNode);
    return;
  }
  // 对未知但已通过字符检查的节点保持宽容，避免合法空白/格式节点被误杀
  return;
}

function parseAndValidate(expr: string): { compiled: any; source: string } {
  basicValidate(expr);

  let parsed: MathNode;
  try {
    parsed = math.parse(expr);
  } catch (err: any) {
    throw new ExpressionError(`表达式解析错误：${err?.message ?? "未知错误"}`, expr);
  }

  validateNode(parsed);

  const compiled = parsed.compile();
  return { compiled, source: expr };
}

export function parseExpression(source: string): ParsedExpression {
  const { compiled } = parseAndValidate(source);

  return {
    source,
    evaluate(context?: EvalContext): number {
      const scope: Record<string, number> = {};
      if (context) {
        for (const [k, v] of Object.entries(context)) {
          if (typeof v === "number") scope[k] = v;
        }
      }

      scope.pi = Math.PI;
      scope.e = Math.E;

      ALLOWED_FUNCTIONS.forEach((fn) => {
        const impl = (math as any)[fn];
        if (typeof impl === "function") (scope as any)[fn] = impl;
      });

      try {
        const raw = compiled.evaluate(scope);
        const result = Array.isArray((raw as any)?.entries)
          ? (raw as any).entries[(raw as any).entries.length - 1]
          : raw;

        const num = Number(result);
        if (Number.isNaN(num)) {
          throw new ExpressionError("表达式没有计算出有效数值，请检查是否有非法运算。", source);
        }
        return num;
      } catch (err: any) {
        if (err instanceof ExpressionError) throw err;
        throw new ExpressionError(`表达式解析/计算出错：${err?.message ?? "未知错误"}`, source);
      }
    },
  };
}
