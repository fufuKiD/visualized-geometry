// src/core/geometry/point.ts

import {
  parseExpression,
  type EvalContext,
  ExpressionError,
} from '../expression/expression';
import type { GeometryId, PointPrimitive } from './types';

export interface PointInit {
  id?: GeometryId;
  label?: string;
  xExpr: string; // x 坐标表达式
  yExpr: string; // y 坐标表达式
}

/**
 * 简单 ID 生成（后面需要可以换成 nanoid 等）
 */
function createGeometryId(prefix: string = 'g'): GeometryId {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * 创建 PointPrimitive：
 * - 解析表达式
 * - 在给定 context 下求值
 * - 返回包含表达式 + 已求值数值坐标的点对象
 */
export function createPoint(
  init: PointInit,
  context?: EvalContext
): PointPrimitive {
  try {
    const xEval = parseExpression(init.xExpr);
    const yEval = parseExpression(init.yExpr);

    const x = xEval.evaluate(context);
    const y = yEval.evaluate(context);

    const id = init.id ?? createGeometryId('pt');

    const point: PointPrimitive = {
      id,
      label: init.label,
      type: 'point',
      xExpr: init.xExpr,
      yExpr: init.yExpr,
      xEval,
      yEval,
      x,
      y,
    };

    return point;
  } catch (err: any) {
    if (err instanceof ExpressionError) {
      throw err;
    }
    throw new ExpressionError(
      `点坐标解析失败：${err?.message ?? '未知错误'}`,
      `${init.xExpr}, ${init.yExpr}`
    );
  }
}

/**
 * 在变量上下文变化时，重新评估点的数值坐标
 */
export function updatePointCoordinates(
  point: PointPrimitive,
  context?: EvalContext
): PointPrimitive {
  const x = point.xEval.evaluate(context);
  const y = point.yEval.evaluate(context);
  return { ...point, x, y };
}
