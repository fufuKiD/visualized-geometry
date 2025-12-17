// src/stores/geometry.ts
import { defineStore } from "pinia";
import type {
  GeometryScene,
  Point,
  Segment,
  Circle,
  Relation,
} from "@/core/geometry/types";

import { createRelation } from "@/core/geometry/relation";
import {
  detectDeterministicRelations,
  type BasicRelation,
} from "@/core/geometry/relation-detect";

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

export interface DeleteResult {
  ok: boolean;
  message?: string;
}

export interface UpdatePointResult {
  ok: boolean;
  message?: string;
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

// ---- 工具类型：点 / 线段 / 圆 ----
export type GeometryTool = "point" | "segment" | "circle";

// ---- Pinia Store ----
export const useGeometryStore = defineStore("geometry", {
  state: () => ({
    scene: createEmptyScene(),
    nextLabelIndex: 0,
    nextIdCounter: 0,
    currentTool: "point" as GeometryTool, // 默认点工具
    selectedId: null as string | null,
    sceneRevision: 0,
  }),

  actions: {
    // FR4 / FR7：切换当前工具
    setCurrentTool(tool: GeometryTool) {
      this.currentTool = tool;
    },
    
    // 保留你原来的 addPoint，方便内部复用
    addPoint(p: Point) {
      this.scene.points[p.id] = p;
    },

    // FR4.1: 根据世界坐标创建点 供画布点击使用
    addPointAtWorldPosition(x: number, y: number): AddPointResult {
      const xExpr = x.toFixed(3);
      const yExpr = y.toFixed(3);

      return this.addPointFromInput(xExpr, yExpr);
    },

    // FR4.2 拖拽时更新点的世界坐标
    updatePointPosition(pointId: string, x: number, y: number) {
      const p = this.scene.points[pointId];
      if (!p) return;

      // 更新数值坐标
      p.x = x;
      p.y = y;

      // 同步更新表达式和求值结果 先简单用数值字符串表示
      const xExpr = x.toFixed(3);
      const yExpr = y.toFixed(3);

      p.xExpr = xExpr;
      p.yExpr = yExpr;
      p.xEval = makeParsedExpressionFallback(xExpr, x);
      p.yEval = makeParsedExpressionFallback(yExpr, y);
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

      // ✅ collinear 依赖点集合
      this.recomputeDeterministicRelations();
      
      this.bumpSceneRevision();

      return { ok: true, pointId: id };
    },

    updatePointFromExpr(pointId: string, xExpr: string, yExpr: string): UpdatePointResult {
      const p = this.scene.points[pointId];
      if (!p) return { ok: false, message: "点不存在" };

      const xRes = parseSimpleExpr(xExpr);
      if (!xRes.ok || xRes.value === undefined) {
        return { ok: false, message: `x 坐标解析失败：${xRes.message ?? ""}` };
      }

      const yRes = parseSimpleExpr(yExpr);
      if (!yRes.ok || yRes.value === undefined) {
        return { ok: false, message: `y 坐标解析失败：${yRes.message ?? ""}` };
      }

      p.xExpr = xExpr;
      p.yExpr = yExpr;
      p.xEval = makeParsedExpressionFallback(xExpr, xRes.value);
      p.yEval = makeParsedExpressionFallback(yExpr, yRes.value);
      p.x = xRes.value;
      p.y = yRes.value;

      // 离散编辑：建议重算一次确定性关系（FR6）
      this.recomputeDeterministicRelations();
      this.bumpSceneRevision();

      return { ok: true };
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

    // FR4.3: 使用已有两个点创建线段 供画布交互使用
    addSegmentBetweenPoints(startPointId: string, endPointId: string): AddLineResult {
      if (startPointId === endPointId) {
        return { ok: false, message: "起点和终点不能是同一个点" };
      }

      const p1 = this.scene.points[startPointId];
      const p2 = this.scene.points[endPointId];

      if (!p1 || !p2) {
        return { ok: false, message: "线段端点不存在" };
      }

      const id = makeId("S", this.nextIdCounter++);
      const label = `${p1.label ?? "P"}${p2.label ?? "P"}`;

      const segment: Segment = {
        id,
        type: "segment",
        label,
        startPointId,
        endPointId,
      };

      this.scene.segments[id] = segment;

      // ✅ 让 FR6 结果立刻进入 scene.relations
      this.recomputeDeterministicRelations();

      this.bumpSceneRevision();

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
      this.bumpSceneRevision();

      return { ok: true, circleId: id };
    },

    // FR4.3: 以一个点为圆心 另一个点在圆上 创建圆
    addCircleFromPoints(centerPointId: string, radiusPointId: string): AddCircleResult {
      if (centerPointId === radiusPointId) {
        return { ok: false, message: "圆心和圆上点不能是同一个点" };
      }

      const center = this.scene.points[centerPointId];
      const rp = this.scene.points[radiusPointId];

      if (!center || !rp) {
        return { ok: false, message: "圆心或圆上点不存在" };
      }

      const dx = rp.x - center.x;
      const dy = rp.y - center.y;
      const r = Math.hypot(dx, dy);

      if (!Number.isFinite(r) || r <= 0) {
        return { ok: false, message: "半径必须为正数" };
      }

      const rExpr = r.toFixed(3);

      const id = makeId("C", this.nextIdCounter++);
      const circle: Circle = {
        id,
        type: "circle",
        label: undefined,
        centerPointId,
        radiusExpr: rExpr,
        radiusEval: makeParsedExpressionFallback(rExpr, r),
        radius: r,
      };

      this.scene.circles[id] = circle;
      this.bumpSceneRevision();

      return { ok: true, circleId: id };
    },

    // 删除一个点 以及依赖它的线段和圆；返回本次实际删除的所有 id
    deletePointAndDependents(pointId: string): Set<string> {
      const deleted = new Set<string>();

      const point = this.scene.points[pointId];
      if (!point) return deleted;

      // 线段
      for (const seg of Object.values(this.scene.segments)) {
        if (seg.startPointId === pointId || seg.endPointId === pointId) {
          deleted.add(seg.id);
        }
      }
      for (const sid of deleted) {
        // 这里只会删到 segment id
        if (this.scene.segments[sid]) delete this.scene.segments[sid];
      }

      // 圆（圆心依赖该点）
      for (const circle of Object.values(this.scene.circles)) {
        if (circle.centerPointId === pointId) {
          deleted.add(circle.id);
        }
      }
      for (const id of Array.from(deleted)) {
        if (this.scene.circles[id]) delete this.scene.circles[id];
      }

      // 点本身
      delete this.scene.points[pointId];
      deleted.add(pointId);

      return deleted;
    },

    // 删除一条线段
    deleteSegment(segmentId: string) {
      if (!this.scene.segments[segmentId]) {
        return;
      }
      delete this.scene.segments[segmentId];
    },

    // 删除一个圆
    deleteCircle(circleId: string) {
      if (!this.scene.circles[circleId]) {
        return;
      }
      delete this.scene.circles[circleId];
    },

    // 根据 id 删除图元 供画布调用（含级联清理 relations / composites）
    deleteElementById(targetId: string): DeleteResult {
      const deletedIds = new Set<string>();

      if (this.scene.points[targetId]) {
        for (const id of this.deletePointAndDependents(targetId)) deletedIds.add(id);
      } else if (this.scene.segments[targetId]) {
        delete this.scene.segments[targetId];
        deletedIds.add(targetId);
      } else if (this.scene.circles[targetId]) {
        delete this.scene.circles[targetId];
        deletedIds.add(targetId);
      } else if (this.scene.relations[targetId]) {
        // 以后 UI 若允许删除关系，先支持上
        delete this.scene.relations[targetId];
        deletedIds.add(targetId);
      } else if (this.scene.composites[targetId]) {
        delete this.scene.composites[targetId];
        deletedIds.add(targetId);
      } else {
        return { ok: false, message: "未找到要删除的图元" };
      }

      // 1) 清理引用已删除 id 的关系（手动关系也不会残留脏引用）
      this.pruneRelationsByDeletedIds(deletedIds);

      // 2) 重算确定性关系（FR6 的关系永远和当前 scene 对齐）
      this.recomputeDeterministicRelations();

      // 3) 修剪 composites（注意：recompute 会替换 relations，顺便把 composite 里失效的 relation child 也干掉）
      this.pruneCompositesByDeletedIds(deletedIds);

      this.bumpSceneRevision();
      return { ok: true };
    },


    // 删除后：清理所有引用已删除 id 的 relations
    pruneRelationsByDeletedIds(deletedIds: Set<string>) {
      for (const [rid, rel] of Object.entries(this.scene.relations)) {
        if (rel.entityIds.some((eid) => deletedIds.has(eid))) {
          delete this.scene.relations[rid];
        }
      }
    },

    // 删除后：修剪 composites.children；为空就删 composite
    pruneCompositesByDeletedIds(deletedIds: Set<string>) {
      const exists = (id: string) =>
        Boolean(
          this.scene.points[id] ||
            this.scene.segments[id] ||
            this.scene.circles[id] ||
            this.scene.relations[id] ||
            this.scene.composites[id]
        );

      for (const [cid, cmp] of Object.entries(this.scene.composites)) {
        const nextChildren = (cmp.children ?? []).filter(
          (childId) => !deletedIds.has(childId) && exists(childId)
        );

        if (nextChildren.length === 0) {
          delete this.scene.composites[cid];
        } else if (nextChildren.length !== cmp.children.length) {
          // 只在发生变化时回写，避免不必要的响应式波动
          this.scene.composites[cid] = { ...cmp, children: nextChildren };
        }
      }
    },

    // FR6：根据当前 scene 自动检测确定性关系，刷新 scene.relations
    recomputeDeterministicRelations() {
      // 1. 调用 core 层检测函数，拿到 BasicRelation 列表
      const basics: BasicRelation[] = detectDeterministicRelations(this.scene);

      // 2. 用字典承载新的 Relation 集合
      const relations: Record<string, Relation> = {};

      for (const br of basics) {
        let entityIds: string[] = [];

        switch (br.kind) {
          case "parallel":
          case "perpendicular":
          case "equal_length":
            entityIds = [...br.segmentIds];
            break;
          case "concurrent":
            entityIds = [...br.segmentIds];
            break;
          case "collinear":
            entityIds = [...br.pointIds];
            break;
        }

        // 使用 FR1 中的 createRelation 统一创建 RelationPrimitive
        const rel = createRelation({
          relationType: br.kind, // 这里依赖 RelationType 已包含 'concurrent'
          entityIds,
        });

        relations[rel.id] = rel;
      }

      // 3. 整体替换 relations，避免残留失效关系
      this.scene.relations = relations;
    },

    setSelectedId(id: string | null) {
      this.selectedId = id;
    },
    clearSelection() {
      this.selectedId = null;
    },

    bumpSceneRevision() {
      this.sceneRevision++;
    },

    // 清空整个场景
    clearAll() {
      this.scene = createEmptyScene();
      this.nextIdCounter = 0;
      this.nextLabelIndex = 0;
      this.selectedId = null;
      this.bumpSceneRevision();
    },
  },
});

