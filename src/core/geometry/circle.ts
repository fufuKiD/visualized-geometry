// src/core/geometry/circle.ts
import { parseExpression, type EvalContext, ExpressionError } from "../expression/expression";
import type { Circle, CircleId } from "./types";

export interface CircleInit {
  id?: CircleId;
  label?: string;
  centerPointId: CircleId;      // 圆心点 ID（PointId）
  radiusExpr: string;  // 半径表达式
}

function createCircleId(): CircleId {
  return `cir_${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * 创建圆：
 * - center 为点 ID
 * - radiusExpr 解析为 radiusValue，必须 > 0
 */
export function createCircle(init: CircleInit, ctx?: EvalContext): Circle {
  try {
    const radiusEval = parseExpression(init.radiusExpr);
    const radius = radiusEval.evaluate(ctx);

    if (radius <= 0) {
      throw new ExpressionError("圆的半径必须为正数。", init.radiusExpr);
    }

    return {
      id: init.id ?? createCircleId(),
      label: init.label,
      type: "circle",                // ✅ FR1.3 的 type
      centerPointId: init.centerPointId, // ✅ 对齐类型和测试
      radiusExpr: init.radiusExpr,
      radiusEval,                    // ✅ 保留解析后的表达式
      radius,                        // ✅ 实际数值半径
    };
  } catch (err: any) {
    if (err instanceof ExpressionError) throw err;
    throw new ExpressionError(
      `圆半径解析失败：${err?.message ?? "未知错误"}`,
      init.radiusExpr
    );
  }
}

/** 重新根据表达式计算半径 */
export function reevaluateCircle(circle: Circle, ctx?: EvalContext): Circle {
  const radiusEval = parseExpression(circle.radiusExpr);
  const radius = radiusEval.evaluate(ctx);

  if (radius <= 0) {
    throw new ExpressionError("圆的半径必须为正数。", circle.radiusExpr);
  }

  return {
    ...circle,
    radiusEval,
    radius,
  };
}
