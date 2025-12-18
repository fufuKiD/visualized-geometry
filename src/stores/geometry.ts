// src/stores/geometry.ts
import { defineStore } from "pinia";
import type {
  GeometryScene,
  Point,
  Segment,
  Circle,
  Relation,
  RelationType,
} from "@/core/geometry/types";

import { createRelation } from "@/core/geometry/relation";
import {
  detectDeterministicRelations,
  type BasicRelation,
} from "@/core/geometry/relation-detect";

// ✅ FR8 imports
import { exportSceneV1 } from "@/ai/exportScene";
import { runReasoningMock } from "@/ai/reasoner";
import type {
  ReasoningRequestV1,
  ReasoningResultV1,
  ExportRelation,
  EntityRef,
} from "@/ai/contracts";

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
  return { raw, value } as unknown as ParsedExpression;
}

function parseSimpleExpr(raw: string): ParseResult {
  const expr = raw.trim();
  if (!expr) {
    return { ok: false, message: "表达式为空" };
  }

  if (/^[+-]?\d+(\.\d+)?$/.test(expr)) {
    return { ok: true, value: Number(expr) };
  }

  const lower = expr.toLowerCase();
  if (lower === "pi") return { ok: true, value: Math.PI };
  if (lower === "e") return { ok: true, value: Math.E };

  if (lower.startsWith("sqrt(") && expr.endsWith(")")) {
    const inner = expr.slice(5, -1);
    const innerResult = parseSimpleExpr(inner);
    if (!innerResult.ok || innerResult.value === undefined) {
      return { ok: false, message: `sqrt 内部解析失败：${innerResult.message ?? ""}` };
    }
    if (innerResult.value < 0) return { ok: false, message: "sqrt 内部必须为非负数" };
    return { ok: true, value: Math.sqrt(innerResult.value) };
  }

  const opMatch = expr.match(/^(.+)\s*([+\-*/])\s*(.+)$/);
  if (opMatch) {
    const [, leftRaw, op, rightRaw] = opMatch;
    const left = parseSimpleExpr(leftRaw);
    if (!left.ok || left.value === undefined) {
      return { ok: false, message: `左侧表达式解析失败：${left.message ?? ""}` };
    }
    const right = parseSimpleExpr(rightRaw);
    if (!right.ok || right.value === undefined) {
      return { ok: false, message: `右侧表达式解析失败：${right.message ?? ""}` };
    }

    let value: number;
    switch (op) {
      case "+": value = left.value + right.value; break;
      case "-": value = left.value - right.value; break;
      case "*": value = left.value * right.value; break;
      case "/":
        if (right.value === 0) return { ok: false, message: "除数不能为 0" };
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

export const useGeometryStore = defineStore("geometry", {
  state: () => ({
    scene: createEmptyScene(),
    nextLabelIndex: 0,
    nextIdCounter: 0,
    currentTool: "point" as GeometryTool,
    selectedId: null as string | null,
    sceneRevision: 0,

    // ✅ FR8 state
    aiStatus: "idle" as "idle" | "pending" | "success" | "error",
    aiResult: null as ReasoningResultV1 | null,
    aiError: null as string | null,
  }),

  actions: {
    setCurrentTool(tool: GeometryTool) {
      this.currentTool = tool;
    },

    addPoint(p: Point) {
      this.scene.points[p.id] = p;
    },

    addPointAtWorldPosition(x: number, y: number): AddPointResult {
      const xExpr = x.toFixed(3);
      const yExpr = y.toFixed(3);
      return this.addPointFromInput(xExpr, yExpr);
    },

    updatePointPosition(pointId: string, x: number, y: number) {
      const p = this.scene.points[pointId];
      if (!p) return;

      p.x = x;
      p.y = y;

      const xExpr = x.toFixed(3);
      const yExpr = y.toFixed(3);

      p.xExpr = xExpr;
      p.yExpr = yExpr;
      p.xEval = makeParsedExpressionFallback(xExpr, x);
      p.yEval = makeParsedExpressionFallback(yExpr, y);
    },

    addPointFromInput(xExpr: string, yExpr: string): AddPointResult {
      const xRes = parseSimpleExpr(xExpr);
      if (!xRes.ok || xRes.value === undefined) {
        return { ok: false, message: `x 坐标解析失败：${xRes.message ?? ""}` };
      }

      const yRes = parseSimpleExpr(yExpr);
      if (!yRes.ok || yRes.value === undefined) {
        return { ok: false, message: `y 坐标解析失败：${yRes.message ?? ""}` };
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

      this.recomputeDeterministicRelations();
      this.bumpSceneRevision();
      return { ok: true };
    },

    addLineFromInput(x1: string, y1: string, x2: string, y2: string): AddLineResult {
      const p1Res = this.addPointFromInput(x1, y1);
      if (!p1Res.ok || !p1Res.pointId) {
        return { ok: false, message: p1Res.message ?? "起点创建失败" };
      }

      const p2Res = this.addPointFromInput(x2, y2);
      if (!p2Res.ok || !p2Res.pointId) {
        return { ok: false, message: p2Res.message ?? "终点创建失败" };
      }

      const id = makeId("S", this.nextIdCounter++);
      const label = `${this.scene.points[p1Res.pointId].label}${this.scene.points[p2Res.pointId].label}`;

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

      this.recomputeDeterministicRelations();
      this.bumpSceneRevision();
      return { ok: true, segmentId: id };
    },

    addCircleFromInput(cxExpr: string, cyExpr: string, rExpr: string): AddCircleResult {
      const centerRes = this.addPointFromInput(cxExpr, cyExpr);
      if (!centerRes.ok || !centerRes.pointId) {
        return { ok: false, message: centerRes.message ?? "圆心创建失败" };
      }

      const rRes = parseSimpleExpr(rExpr);
      if (!rRes.ok || rRes.value === undefined) {
        return { ok: false, message: `半径解析失败：${rRes.message ?? ""}` };
      }
      if (rRes.value <= 0) return { ok: false, message: "半径必须为正数" };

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

    addCircleFromPoints(centerPointId: string, radiusPointId: string): AddCircleResult {
      if (centerPointId === radiusPointId) {
        return { ok: false, message: "圆心和圆上点不能是同一个点" };
      }

      const center = this.scene.points[centerPointId];
      const rp = this.scene.points[radiusPointId];
      if (!center || !rp) return { ok: false, message: "圆心或圆上点不存在" };

      const r = Math.hypot(rp.x - center.x, rp.y - center.y);
      if (!Number.isFinite(r) || r <= 0) return { ok: false, message: "半径必须为正数" };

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

    addManualRelation(relationType: RelationType, entityIds: string[]) {
      const rel = createRelation({ relationType, entityIds });
      (rel as any).source = "manual";
      this.scene.relations[rel.id] = rel;
      this.bumpSceneRevision();
      return rel.id;
    },

    deletePointAndDependents(pointId: string): Set<string> {
      const deleted = new Set<string>();
      const point = this.scene.points[pointId];
      if (!point) return deleted;

      for (const seg of Object.values(this.scene.segments)) {
        if (seg.startPointId === pointId || seg.endPointId === pointId) deleted.add(seg.id);
      }
      for (const sid of deleted) {
        if (this.scene.segments[sid]) delete this.scene.segments[sid];
      }

      for (const circle of Object.values(this.scene.circles)) {
        if (circle.centerPointId === pointId) deleted.add(circle.id);
      }
      for (const id of Array.from(deleted)) {
        if (this.scene.circles[id]) delete this.scene.circles[id];
      }

      delete this.scene.points[pointId];
      deleted.add(pointId);
      return deleted;
    },

    deleteSegment(segmentId: string) {
      if (!this.scene.segments[segmentId]) return;
      delete this.scene.segments[segmentId];
    },

    deleteCircle(circleId: string) {
      if (!this.scene.circles[circleId]) return;
      delete this.scene.circles[circleId];
    },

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
        delete this.scene.relations[targetId];
        deletedIds.add(targetId);
      } else if (this.scene.composites[targetId]) {
        delete this.scene.composites[targetId];
        deletedIds.add(targetId);
      } else {
        return { ok: false, message: "未找到要删除的图元" };
      }

      this.pruneRelationsByDeletedIds(deletedIds);
      this.recomputeDeterministicRelations();
      this.pruneCompositesByDeletedIds(deletedIds);

      this.bumpSceneRevision();
      return { ok: true };
    },

    pruneRelationsByDeletedIds(deletedIds: Set<string>) {
      for (const [rid, rel] of Object.entries(this.scene.relations)) {
        if (rel.entityIds.some((eid) => deletedIds.has(eid))) {
          delete this.scene.relations[rid];
        }
      }
    },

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
          this.scene.composites[cid] = { ...cmp, children: nextChildren };
        }
      }
    },

    // ✅ FR6：只刷新 deterministic，保留 manual/ai
    recomputeDeterministicRelations() {
      const keep: Record<string, Relation> = {};
      for (const [rid, rel] of Object.entries(this.scene.relations)) {
        const src = (rel as any).source ?? "deterministic";
        if (src !== "deterministic") keep[rid] = rel;
      }

      const basics: BasicRelation[] = detectDeterministicRelations(this.scene);
      const deterministic: Record<string, Relation> = {};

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

        const rel = createRelation({ relationType: br.kind, entityIds });
        (rel as any).source = "deterministic";
        deterministic[rel.id] = rel;
      }

      this.scene.relations = { ...keep, ...deterministic };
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

    clearAll() {
      this.scene = createEmptyScene();
      this.nextIdCounter = 0;
      this.nextLabelIndex = 0;
      this.selectedId = null;

      // 清掉 AI
      this.aiStatus = "idle";
      this.aiResult = null;
      this.aiError = null;

      this.bumpSceneRevision();
    },

    // ----------------------------
    // ✅ FR8 actions
    // ----------------------------
    clearAIResult() {
      this.aiStatus = "idle";
      this.aiResult = null;
      this.aiError = null;
    },

    async runAIReasoning(question?: string) {
      this.aiStatus = "pending";
      this.aiError = null;

      try {
        const req: ReasoningRequestV1 = {
          version: "VG_REASON_REQ_V1",
          scene: exportSceneV1(this.scene),
          question,
        };

        // 先 mock 跑通 FR8 主链路（后续可换 runReasoningViaApi）
        this.aiResult = await runReasoningMock(req);
        this.aiStatus = "success";
      } catch (e: any) {
        this.aiStatus = "error";
        this.aiError = e?.message ?? String(e);
      }
    },

    applyAIRelations(rels: ExportRelation[]) {
      const strip = (ref: EntityRef) => ref.split(":")[1];

      const exists = (id: string) =>
        Boolean(
          this.scene.points[id] ||
            this.scene.segments[id] ||
            this.scene.circles[id] ||
            this.scene.composites[id]
        );

      for (const r of rels) {
        const entityIds = r.entities.map(strip).filter((id) => exists(id));
        if (entityIds.length === 0) continue;

        const rid = this.addManualRelation(r.type as any, entityIds);
        const stored = this.scene.relations[rid];
        (stored as any).source = "ai";
      }

      this.bumpSceneRevision();
    },
  },
});
