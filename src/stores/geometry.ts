// src/stores/geometry.ts
import { defineStore } from "pinia";
import type {
  GeometryScene,
  Point,
  Segment,
  Circle,
} from "@/core/geometry/types";

// ---- 结果类型（让 Toolbar 能拿到 ok / message） ----
export interface AddPointResult {
  ok: boolean;
  message?: string;
  pointId?: string;
}

export interface AddLineResult {
  ok: boolean;
  message?: string;
  segmentId?: string;
}

export interface AddCircleResult {
  ok: boolean;
  message?: string;
  circleId?: string;
}

// ---- 内部表达式解析结果 ----
interface ParseResult {
  ok: boolean;
  value?: number;
  message?: string;
}

import type { ParsedExpression } from "@/core/expression/expression";

function makeParsedExpressionFallback(raw: string, value: number): ParsedExpression {
  // ⚠️ 这里用 as unknown as 是为了“先对齐类型、先跑通 FR3.1”
  // 后续 FR2 完整接入时，把它替换为真实的 parse + eval 结果即可
  return { raw, value } as unknown as ParsedExpression;
}

// 简单、安全的表达式解析：
// 支持：
//
//  - 纯数字： 1, -2.5
//  - 常数： pi, e
//  - sqrt(x)：x 为简单表达式（递归解析）
//  - 简单二元运算： left op right  （如 pi/3, 2*sqrt(2)）
//    注意：只支持一个运算符，不支持 1+2+3 这种多项式。
function parseSimpleExpr(raw: string): ParseResult {
  const expr = raw.trim();
  if (!expr) {
    return { ok: false, message: "表达式为空" };
  }

  // 纯数字
  if (/^[+-]?\d+(\.\d+)?$/.test(expr)) {
    return { ok: true, value: Number(expr) };
  }

  // pi / e
  const lower = expr.toLowerCase();
  if (lower === "pi") {
    return { ok: true, value: Math.PI };
  }
  if (lower === "e") {
    return { ok: true, value: Math.E };
  }

  // sqrt(...)
  if (lower.startsWith("sqrt(") && expr.endsWith(")")) {
    const inner = expr.slice(5, -1); // 去掉 sqrt( 和 )
    const innerResult = parseSimpleExpr(inner);
    if (!innerResult.ok || innerResult.value === undefined) {
      return {
        ok: false,
        message: `sqrt 内部解析失败：${innerResult.message ?? ""}`,
      };
    }
    if (innerResult.value < 0) {
      return { ok: false, message: "sqrt 内部必须为非负数" };
    }
    return { ok: true, value: Math.sqrt(innerResult.value) };
  }

  // 简单二元运算：left op right
  // 形式类似： pi/3, sqrt(2)*2, 2*pi
  const opMatch = expr.match(
    /^(.+)\s*([+\-*/])\s*(.+)$/
  );
  if (opMatch) {
    const [, leftRaw, op, rightRaw] = opMatch;
    const left = parseSimpleExpr(leftRaw);
    if (!left.ok || left.value === undefined) {
      return {
        ok: false,
        message: `左侧表达式解析失败：${left.message ?? ""}`,
      };
    }
    const right = parseSimpleExpr(rightRaw);
    if (!right.ok || right.value === undefined) {
      return {
        ok: false,
        message: `右侧表达式解析失败：${right.message ?? ""}`,
      };
    }

    let value: number;
    switch (op) {
      case "+":
        value = left.value + right.value;
        break;
      case "-":
        value = left.value - right.value;
        break;
      case "*":
        value = left.value * right.value;
        break;
      case "/":
        if (right.value === 0) {
          return { ok: false, message: "除数不能为 0" };
        }
        value = left.value / right.value;
        break;
      default:
        return { ok: false, message: `不支持的运算符 ${op}` };
    }
    return { ok: true, value };
  }

  return { ok: false, message: `暂不支持的表达式：${expr}` };
}

// ---- 辅助函数 ----
function createEmptyScene(): GeometryScene {
  return {
    points: {},
    segments: {},
    circles: {},
    relations: {},
    composites: {},
  };
}

function makeId(prefix: string, counter: number): string {
  return `${prefix}_${counter}`;
}

const LABELS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

function indexToLabel(index: number): string {
  const base = LABELS[index % LABELS.length];
  const repeat = Math.floor(index / LABELS.length);
  return repeat === 0 ? base : `${base}${repeat + 1}`;
}

// ---- Pinia Store ----
export const useGeometryStore = defineStore("geometry", {
  state: () => ({
    scene: createEmptyScene(),
    nextLabelIndex: 0,
    nextIdCounter: 0,
  }),

  actions: {
    // 保留你原来的 addPoint，方便内部复用
    addPoint(p: Point) {
      this.scene.points[p.id] = p;
    },

    // FR1.1: 从输入创建点
    addPointFromInput(xExpr: string, yExpr: string): AddPointResult {
      const xRes = parseSimpleExpr(xExpr);
      if (!xRes.ok || xRes.value === undefined) {
        return {
          ok: false,
          message: `x 坐标解析失败：${xRes.message ?? ""}`,
        };
      }

      const yRes = parseSimpleExpr(yExpr);
      if (!yRes.ok || yRes.value === undefined) {
        return {
          ok: false,
          message: `y 坐标解析失败：${yRes.message ?? ""}`,
        };
      }

      const id = makeId("P", this.nextIdCounter++);
      const label = indexToLabel(this.nextLabelIndex++);

      const p: Point = {
        id,
        type: "point",
        label,
        xExpr,
        yExpr,
        xEval: makeParsedExpressionFallback(xExpr, xRes.value),
        yEval: makeParsedExpressionFallback(yExpr, yRes.value),
        x: xRes.value,
        y: yRes.value,
      };

      this.scene.points[id] = p;

      return { ok: true, pointId: id };
    },

    // FR1.2: 从输入创建线段（这里只是简单做：根据坐标新建两个点 + 一条线段）
    addLineFromInput(
      x1: string,
      y1: string,
      x2: string,
      y2: string
    ): AddLineResult {
      const p1Res = this.addPointFromInput(x1, y1);
      if (!p1Res.ok || !p1Res.pointId) {
        return {
          ok: false,
          message: p1Res.message ?? "起点创建失败",
        };
      }

      const p2Res = this.addPointFromInput(x2, y2);
      if (!p2Res.ok || !p2Res.pointId) {
        return {
          ok: false,
          message: p2Res.message ?? "终点创建失败",
        };
      }

      const id = makeId("S", this.nextIdCounter++);
      const label = `${this.scene.points[p1Res.pointId].label}${
        this.scene.points[p2Res.pointId].label
      }`;

      const segment: Segment = {
        id,
        type: "segment",
        label,
        startPointId: p1Res.pointId,
        endPointId: p2Res.pointId,
      };

      this.scene.segments[id] = segment;

      return { ok: true, segmentId: id };
    },

    // FR1.3: 从输入创建圆
    addCircleFromInput(
      cxExpr: string,
      cyExpr: string,
      rExpr: string
    ): AddCircleResult {
      // 先创建圆心点
      const centerRes = this.addPointFromInput(cxExpr, cyExpr);
      if (!centerRes.ok || !centerRes.pointId) {
        return {
          ok: false,
          message: centerRes.message ?? "圆心创建失败",
        };
      }

      const rRes = parseSimpleExpr(rExpr);
      if (!rRes.ok || rRes.value === undefined) {
        return {
          ok: false,
          message: `半径解析失败：${rRes.message ?? ""}`,
        };
      }
      if (rRes.value <= 0) {
        return { ok: false, message: "半径必须为正数" };
      }

      const id = makeId("C", this.nextIdCounter++);
      const circle: Circle = {
        id,
        type: "circle",
        label: undefined,
        centerPointId: centerRes.pointId,
        radiusExpr: rExpr,
        radiusEval: makeParsedExpressionFallback(rExpr, rRes.value),
        radius: rRes.value,
      };

      this.scene.circles[id] = circle;

      return { ok: true, circleId: id };
    },

    // 清空整个场景
    clearAll() {
      this.scene = createEmptyScene();
      this.nextIdCounter = 0;
      this.nextLabelIndex = 0;
    },
  },
});
