// src/stores/geometry.ts
import { defineStore } from "pinia";
import type {
  GeometryScene,
  Point,
  Segment,
  Circle,
  Relation,
  RelationType,
  CompositeShape,
} from "@/core/geometry/types";

import { createRelation } from "@/core/geometry/relation";
import {
  detectDeterministicRelations,
  type BasicRelation,
} from "@/core/geometry/relation-detect";

// ✅ FR8 imports
import { exportSceneV1 } from "@/ai/exportScene";
import {
  getApiConfig,
  getReasonerRuntimeInfo,
  ReasonerApiError,
  runReasoningWithFallback,
} from "@/ai/reasoner";
import { createComposite } from "@/core/geometry/composite";
import type {
  ReasoningRequestV1,
  ReasoningResultV1,
  ExportRelation,
  EntityRef,
} from "@/ai/contracts";

import { sceneStorage } from "@/storage/sceneStorage";
import type { SaveIndexEntryV1, PersistedViewStateV1 } from "@/storage/types";
import { useViewStore } from "@/stores/view";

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

export interface StorageResult {
  ok: boolean;
  message?: string;
  id?: string;
}

export interface ExportJsonResult {
  ok: boolean;
  message?: string;
  json?: string;
}

// 组合模板类型与参数
export type CompositeTemplateKey =
  | "right_triangle"
  | "rectangle"
  | "isosceles_triangle"
  | "equilateral_triangle"
  | "square"
  | "parallelogram"
  | "trapezoid_isosceles"
  | "trapezoid_right"
  | "triangle_2s1a"
  | "circle_chord"
  | "circle_tangent";

export interface CompositeTemplateParams {
  width?: number;
  height?: number;
  base?: number;
  top?: number;
  side?: number;
  offset?: number;
  angleDeg?: number;
  sideA?: number;
  sideB?: number;
  radius?: number;
  chord?: number;
  tangentLength?: number;
}

// ---- 内部表达式解析结果 ----
interface ParseResult {
  ok: boolean;
  value?: number;
  message?: string;
}

import { parseExpression, type ParsedExpression, ExpressionError } from "@/core/expression/expression";

function makeParsedExpressionFallback(
  raw: string,
  value: number
): ParsedExpression {
  return {
    source: raw,
    evaluate: () => value,
  } satisfies ParsedExpression as ParsedExpression;
}

function parseSimpleExpr(raw: string): ParseResult {
  try {
    const val = parseExpression(raw).evaluate();
    return { ok: true, value: val };
  } catch (err: any) {
    const msg = err instanceof ExpressionError ? err.message : String(err);
    return { ok: false, message: msg };
  }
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

function ensurePositive(value: any, fallback: number): number {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : fallback;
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

// ✅ FR9.2：记录“上次打开”的 save id（用于刷新自动恢复）
const LAST_OPENED_KEY = "vg:last_opened_save_id:v1";

function safeSetLastOpened(id: string) {
  try {
    localStorage.setItem(LAST_OPENED_KEY, id);
  } catch {
    // ignore
  }
}

function safeGetLastOpened(): string | null {
  try {
    return localStorage.getItem(LAST_OPENED_KEY);
  } catch {
    return null;
  }
}

function safeClearLastOpened() {
  try {
    localStorage.removeItem(LAST_OPENED_KEY);
  } catch {
    // ignore
  }
}

const AI_OPTIONS_KEY = "vg:ai_options:v1";

type AiOptions = { allowMockFallback: boolean; maxRetry: number };

function readAiOptionsFromStorage(defaults: AiOptions): AiOptions {
  try {
    const raw = localStorage.getItem(AI_OPTIONS_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    const allowMockFallback = typeof parsed.allowMockFallback === "boolean" ? parsed.allowMockFallback : defaults.allowMockFallback;
    const maxRetry = Number.isFinite(parsed.maxRetry) && parsed.maxRetry > 0 ? Math.floor(parsed.maxRetry) : defaults.maxRetry;
    return { allowMockFallback, maxRetry };
  } catch {
    return defaults;
  }
}

function persistAiOptions(options: AiOptions) {
  try {
    localStorage.setItem(AI_OPTIONS_KEY, JSON.stringify(options));
  } catch {
    // ignore
  }
}

// ✅ Export JSON 版本
const VG_EXPORT_V1 = "VG_SCENE_EXPORT_V1";

function coerceNumber(v: any, fallback: number): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function deriveCountersFromScene(scene: GeometryScene): { nextIdCounter: number; nextLabelIndex: number } {
  // 1) nextIdCounter: 从形如 "P_12" / "S_3" / "C_9" 中取最大数字 + 1
  let max = -1;
  const scan = (id: string) => {
    const m = id.match(/_(\d+)$/);
    if (!m) return;
    const n = Number(m[1]);
    if (Number.isFinite(n)) max = Math.max(max, n);
  };

  Object.keys(scene.points).forEach(scan);
  Object.keys(scene.segments).forEach(scan);
  Object.keys(scene.circles).forEach(scan);
  Object.keys(scene.relations).forEach(scan);
  Object.keys(scene.composites).forEach(scan);

  // 2) nextLabelIndex: 点的数量（近似即可）
  const labelCount = Object.keys(scene.points).length;

  return {
    nextIdCounter: max >= 0 ? max + 1 : 0,
    nextLabelIndex: labelCount,
  };
}

function relationKey(type: RelationType, entityIds: string[]): string {
  return `${type}|${[...entityIds].sort().join(",")}`;
}

function buildCompositeSubScene(
  composite: CompositeShape,
  scene: GeometryScene
): GeometryScene | null {
  const segments: Record<string, Segment> = {};
  const points: Record<string, Point> = {};

  for (const childId of composite.children ?? []) {
    const seg = scene.segments[childId];
    if (!seg) continue;
    segments[seg.id] = seg;

    const p1 = scene.points[seg.startPointId];
    const p2 = scene.points[seg.endPointId];
    if (p1) points[p1.id] = p1;
    if (p2) points[p2.id] = p2;
  }

  if (Object.keys(segments).length === 0) return null;

  return {
    points,
    segments,
    circles: {},
    relations: {},
    composites: {},
  };
}

// ---- 工具类型：点 / 线段 / 圆 ----
export type GeometryTool = "point" | "segment" | "circle" | "composite";

const API_DEFAULTS = getApiConfig();

export const useGeometryStore = defineStore("geometry", {
  state: () => ({
    scene: createEmptyScene(),
    nextLabelIndex: 0,
    nextIdCounter: 0,
    currentTool: "point" as GeometryTool,
    selectedId: null as string | null,
    sceneRevision: 0,

    // ✅ FR9.2：给 UI 用的 lastOpened（不强依赖，但有用）
    lastOpenedId: safeGetLastOpened() as string | null,

    // ✅ FR8 state
    aiStatus: "idle" as "idle" | "pending" | "success" | "error",
    aiResult: null as ReasoningResultV1 | null,
    aiError: null as string | null,
    aiOptionsDefaults: {
      allowMockFallback: API_DEFAULTS.allowMockFallback,
      maxRetry: API_DEFAULTS.maxRetry,
    } as AiOptions,
    aiOptions: readAiOptionsFromStorage({
      allowMockFallback: API_DEFAULTS.allowMockFallback,
      maxRetry: API_DEFAULTS.maxRetry,
    }),
    aiMeta: {
      durationMs: null as number | null,
      endpoint: getReasonerRuntimeInfo().endpoint ?? null,
      mode: getReasonerRuntimeInfo().mode,
      usedMock: null as boolean | null,
    },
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

    updatePointFromExpr(
      pointId: string,
      xExpr: string,
      yExpr: string
    ): UpdatePointResult {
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

    addLineFromInput(
      x1: string,
      y1: string,
      x2: string,
      y2: string
    ): AddLineResult {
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

    addSegmentBetweenPoints(
      startPointId: string,
      endPointId: string,
      options?: { ownedPointIds?: string[] }
    ): AddLineResult {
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
      const ownedPointIds = (options?.ownedPointIds ?? []).filter((pid) => pid === startPointId || pid === endPointId);

      const segment: Segment = {
        id,
        type: "segment",
        label,
        startPointId,
        endPointId,
        ownedPointIds: ownedPointIds.length > 0 ? [...new Set(ownedPointIds)] : undefined,
      };

      this.scene.segments[id] = segment;

      this.recomputeDeterministicRelations();
      this.bumpSceneRevision();
      return { ok: true, segmentId: id };
    },

    addCircleFromInput(
      cxExpr: string,
      cyExpr: string,
      rExpr: string
    ): AddCircleResult {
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

    addCircleFromPoints(
      centerPointId: string,
      radiusPointId: string,
      options?: { ownedPointIds?: string[] }
    ): AddCircleResult {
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

      const ownedPointIds = (options?.ownedPointIds ?? []).filter((pid) => pid === centerPointId || pid === radiusPointId);

      const circle: Circle = {
        id,
        type: "circle",
        label: undefined,
        centerPointId,
        radiusExpr: rExpr,
        radiusEval: makeParsedExpressionFallback(rExpr, r),
        radius: r,
        ownedPointIds: ownedPointIds.length > 0 ? [...new Set(ownedPointIds)] : undefined,
      };

      this.scene.circles[id] = circle;
      this.bumpSceneRevision();
      return { ok: true, circleId: id };
    },

    addManualRelation(relationType: RelationType, entityIds: string[]) {
      const rel = createRelation({ relationType, entityIds, source: "manual" });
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

    isPointShared(pointId: string, excludingIds: Set<string> = new Set()): boolean {
      for (const seg of Object.values(this.scene.segments)) {
        if (excludingIds.has(seg.id)) continue;
        if (seg.startPointId === pointId || seg.endPointId === pointId) return true;
      }

      for (const circle of Object.values(this.scene.circles)) {
        if (excludingIds.has(circle.id)) continue;
        if (circle.centerPointId === pointId || circle.ownedPointIds?.includes(pointId)) return true;
      }

      for (const composite of Object.values(this.scene.composites)) {
        if (excludingIds.has(composite.id)) continue;
        if (composite.children.includes(pointId) || composite.ownedPointIds?.includes(pointId)) return true;
      }

      for (const rel of Object.values(this.scene.relations)) {
        if (excludingIds.has(rel.id)) continue;
        if (rel.entityIds.includes(pointId)) return true;
      }

      return false;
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
      const ownedPointDeletes: string[] = [];
      const excludeIds = new Set<string>([targetId]);

      if (this.scene.points[targetId]) {
        for (const id of this.deletePointAndDependents(targetId)) deletedIds.add(id);
      } else if (this.scene.segments[targetId]) {
        const seg = this.scene.segments[targetId];
        const ownedCandidates = seg.ownedPointIds ? [...new Set(seg.ownedPointIds)] : [];
        delete this.scene.segments[targetId];
        deletedIds.add(targetId);

        for (const pid of ownedCandidates) {
          if (!this.scene.points[pid]) continue;
          if (this.isPointShared(pid, excludeIds)) continue;
          ownedPointDeletes.push(pid);
        }
      } else if (this.scene.circles[targetId]) {
        const circle = this.scene.circles[targetId];
        const ownedCandidates = circle.ownedPointIds ? [...new Set(circle.ownedPointIds)] : [];
        delete this.scene.circles[targetId];
        deletedIds.add(targetId);

        for (const pid of ownedCandidates) {
          if (!this.scene.points[pid]) continue;
          if (this.isPointShared(pid, excludeIds)) continue;
          ownedPointDeletes.push(pid);
        }
      } else if (this.scene.relations[targetId]) {
        delete this.scene.relations[targetId];
        deletedIds.add(targetId);
      } else if (this.scene.composites[targetId]) {
        for (const id of this.deleteCompositeCascade(targetId)) deletedIds.add(id);
      } else {
        return { ok: false, message: "未找到要删除的图元" };
      }

      for (const pid of ownedPointDeletes) {
        for (const id of this.deletePointAndDependents(pid)) deletedIds.add(id);
      }

      this.pruneRelationsByDeletedIds(deletedIds);
      this.recomputeDeterministicRelations();
      this.pruneCompositesByDeletedIds(deletedIds);

      this.bumpSceneRevision();
      return { ok: true };
    },

    // 删除组合及其子元素，包含依赖清理；若子元素是点，会同时删掉依赖它的线段/圆
    deleteCompositeCascade(compositeId: string): Set<string> {
      const deleted = new Set<string>();
      const composite = this.scene.composites[compositeId];
      if (!composite) return deleted;

      const ownsAllPoints = Boolean(composite.ownsPoints && (!composite.ownedPointIds || composite.ownedPointIds.length === 0));
      const ownedPointSet = new Set(composite.ownedPointIds ?? []);

      for (const childId of composite.children ?? []) {
        if (this.scene.points[childId]) {
          const shouldDeletePoint = ownsAllPoints || ownedPointSet.has(childId);
          if (shouldDeletePoint) {
            for (const id of this.deletePointAndDependents(childId)) deleted.add(id);
          }
        } else if (this.scene.segments[childId]) {
          delete this.scene.segments[childId];
          deleted.add(childId);
        } else if (this.scene.circles[childId]) {
          delete this.scene.circles[childId];
          deleted.add(childId);
        } else if (this.scene.relations[childId]) {
          delete this.scene.relations[childId];
          deleted.add(childId);
        } else if (this.scene.composites[childId]) {
          for (const id of this.deleteCompositeCascade(childId)) deleted.add(id);
        }
      }

      delete this.scene.composites[compositeId];
      deleted.add(compositeId);
      return deleted;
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
        } else if (nextChildren.length !== (cmp.children ?? []).length) {
          this.scene.composites[cid] = { ...cmp, children: nextChildren };
        }
      }
    },

    // ✅ FR6：只刷新 deterministic，保留 manual/ai
    recomputeDeterministicRelations() {
      const keep: Record<string, Relation> = {};
      for (const [rid, rel] of Object.entries(this.scene.relations)) {
        const src = rel.source ?? (rel as any).source ?? "deterministic";
        if (src !== "deterministic" && src !== "deterministic-composite") keep[rid] = rel;
      }

      const deterministicByKey: Record<string, Relation> = {};
      const deterministicById: Record<string, Relation> = {};
      const upsertDeterministic = (rel: Relation) => {
        const key = relationKey(rel.relationType, rel.entityIds);
        const existing = deterministicByKey[key];
        const id = existing?.id ?? rel.id ?? key; // 让 id 与 key 稳定对齐，便于选中/面板查找

        const next: Relation = {
          ...existing,
          ...rel,
          id,
          relationType: rel.relationType,
          entityIds: rel.entityIds,
        };

        deterministicByKey[key] = next;
        deterministicById[id] = next;
      };

      const basics: BasicRelation[] = detectDeterministicRelations(this.scene);
      for (const br of basics) {
        let entityIds: string[] = [];

        switch (br.kind) {
          case "parallel":
          case "perpendicular":
          case "equal_length":
          case "concurrent":
            entityIds = [...br.segmentIds];
            break;
          case "collinear":
            entityIds = [...br.pointIds];
            break;
        }

        const rel = createRelation({ relationType: br.kind, entityIds, source: "deterministic" });
        upsertDeterministic(rel);
      }

      // 在组合范围内再跑一次确定性关系检测，标记 source 为 deterministic-composite
      for (const cmp of Object.values(this.scene.composites)) {
        const subScene = buildCompositeSubScene(cmp, this.scene);
        if (!subScene) continue;

        const subBasics = detectDeterministicRelations(subScene);
        for (const br of subBasics) {
          let entityIds: string[] = [];

          switch (br.kind) {
            case "parallel":
            case "perpendicular":
            case "equal_length":
            case "concurrent":
              entityIds = [...br.segmentIds];
              break;
            case "collinear":
              entityIds = [...br.pointIds];
              break;
          }

          const rel = createRelation({
            relationType: br.kind,
            entityIds,
            source: "deterministic-composite",
            compositeId: cmp.id,
          });

          upsertDeterministic(rel);
        }
      }

      this.scene.relations = { ...keep, ...deterministicById };

      this.bumpSceneRevision();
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

    listLocalSaves(): SaveIndexEntryV1[] {
      return sceneStorage.list();
    },

    saveToLocal(name?: string): StorageResult {
      try {
        const viewStore = useViewStore();

        const payload = {
          scene: this.scene,
          view: {
            center: { ...viewStore.center },
            zoom: viewStore.zoom,
          } as PersistedViewStateV1,
          ui: {
            nextIdCounter: this.nextIdCounter,
            nextLabelIndex: this.nextLabelIndex,
            currentTool: this.currentTool,
            selectedId: this.selectedId,
          },
        };

        const rec = sceneStorage.put({ name, payload });

        // ✅ 记录“上次打开/保存”
        safeSetLastOpened(rec.id);
        this.lastOpenedId = rec.id;

        return { ok: true, id: rec.id };
      } catch (e: any) {
        return { ok: false, message: e?.message ?? String(e) };
      }
    },

    loadFromLocal(id: string): StorageResult {
      const rec = sceneStorage.get(id);
      if (!rec) return { ok: false, message: "未找到该保存记录（可能已被删除或损坏）" };

      // 1) scene
      this.scene = rec.payload.scene;

      // 2) ui（兼容旧记录缺失）
      const ui = rec.payload.ui;
      if (ui) {
        this.nextIdCounter = ui.nextIdCounter ?? 0;
        this.nextLabelIndex = ui.nextLabelIndex ?? 0;
        this.currentTool = (ui.currentTool as any) ?? "point";
        this.selectedId = ui.selectedId ?? null;
      } else {
        // 尝试从 scene 推导计数器，避免后续新建 id/label 冲突
        const derived = deriveCountersFromScene(this.scene);
        this.nextIdCounter = derived.nextIdCounter;
        this.nextLabelIndex = derived.nextLabelIndex;
        this.selectedId = null;
      }

      // 3) 安全清 AI（避免旧 aiResult/scene 不一致）
      this.aiStatus = "idle";
      this.aiResult = null;
      this.aiError = null;

      // 4) deterministic 刷新（保留 manual/ai）
      this.recomputeDeterministicRelations();

      // 5) view（如果有）
      const view = rec.payload.view;
      if (view) {
        const viewStore = useViewStore();
        viewStore.setView(view.center, view.zoom);
      }

      // ✅ 记录“上次打开”
      safeSetLastOpened(id);
      this.lastOpenedId = id;

      this.bumpSceneRevision();
      return { ok: true };
    },

    // ✅ FR9.2：启动时自动恢复（优先 lastOpened，否则最新一条）
    loadLastOpenedOrLatest(): StorageResult {
      const last = safeGetLastOpened();
      if (last) {
        const r = this.loadFromLocal(last);
        if (r.ok) return r;
        safeClearLastOpened();
        this.lastOpenedId = null;
      }

      const list = this.listLocalSaves();
      if (list.length > 0) {
        const sorted = [...list].sort((a, b) => {
          const ta = Date.parse(a.updatedAt as any);
          const tb = Date.parse(b.updatedAt as any);
          if (!Number.isFinite(ta) || !Number.isFinite(tb)) return 0;
          return tb - ta;
        });
        return this.loadFromLocal(sorted[0].id);
      }

      return { ok: false, message: "暂无可恢复的存档" };
    },

    deleteLocalSave(id: string): StorageResult {
      try {
        sceneStorage.delete(id);

        if (safeGetLastOpened() === id) {
          safeClearLastOpened();
          this.lastOpenedId = null;
        }

        return { ok: true };
      } catch (e: any) {
        return { ok: false, message: e?.message ?? String(e) };
      }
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
      this.aiMeta = { durationMs: null, endpoint: getReasonerRuntimeInfo().endpoint ?? null, mode: getReasonerRuntimeInfo().mode, usedMock: null };

      this.bumpSceneRevision();
    },

    // ----------------------------
    // ✅ FR9.3：导出 / 导入 JSON（分享/备份）
    // ----------------------------
    exportToJson(pretty = true): ExportJsonResult {
      try {
        const viewStore = useViewStore();

        const payload = {
          version: VG_EXPORT_V1,
          exportedAt: new Date().toISOString(),
          scene: this.scene,
          view: {
            center: { ...viewStore.center },
            zoom: viewStore.zoom,
          },
          ui: {
            nextIdCounter: this.nextIdCounter,
            nextLabelIndex: this.nextLabelIndex,
            currentTool: this.currentTool,
            selectedId: this.selectedId,
          },
        };

        const json = JSON.stringify(payload, null, pretty ? 2 : 0);
        return { ok: true, json };
      } catch (e: any) {
        return { ok: false, message: e?.message ?? String(e) };
      }
    },

    importFromJson(jsonText: string): StorageResult {
      try {
        const obj = JSON.parse(jsonText);

        // 兼容：只要有 scene 就尽量导入
        const scene: GeometryScene | undefined = obj?.scene;
        if (!scene || typeof scene !== "object") {
          return { ok: false, message: "导入失败：JSON 中缺少 scene" };
        }

        this.scene = scene;

        // ui
        const ui = obj?.ui;
        if (ui) {
          this.nextIdCounter = coerceNumber(ui.nextIdCounter, 0);
          this.nextLabelIndex = coerceNumber(ui.nextLabelIndex, 0);
          this.currentTool = (ui.currentTool as any) ?? "point";
          this.selectedId = ui.selectedId ?? null;
        } else {
          const derived = deriveCountersFromScene(this.scene);
          this.nextIdCounter = derived.nextIdCounter;
          this.nextLabelIndex = derived.nextLabelIndex;
          this.selectedId = null;
        }

        // 清 AI
        this.aiStatus = "idle";
        this.aiResult = null;
        this.aiError = null;

        // deterministic 刷新（保留 manual/ai）
        this.recomputeDeterministicRelations();

        // view
        const view = obj?.view;
        if (view) {
          const viewStore = useViewStore();
          viewStore.setView(
            {
              x: coerceNumber(view?.center?.x, 0),
              y: coerceNumber(view?.center?.y, 0),
            },
            coerceNumber(view?.zoom, 1)
          );
        }

        this.bumpSceneRevision();
        return { ok: true };
      } catch (e: any) {
        return { ok: false, message: e?.message ?? "导入失败：JSON 解析错误" };
      }
    },

    // ----------------------------
    // ✅ FR8 actions
    // ----------------------------
    createCompositeFromPoints(points: { x: number; y: number }[], templateKey?: string): StorageResult {
      try {
        if (!Array.isArray(points) || points.length < 3) {
          return { ok: false, message: "至少需要 3 个点" };
        }

        const format = (n: number) => n.toFixed(3);

        const pointIds: string[] = [];
        for (const p of points) {
          const res = this.addPointFromInput(format(p.x), format(p.y));
          if (!res.ok || !res.pointId) throw new Error(res.message ?? "点创建失败");
          pointIds.push(res.pointId);
        }

        const segmentIds: string[] = [];
        for (let i = 0; i < pointIds.length; i++) {
          const a = pointIds[i];
          const b = pointIds[(i + 1) % pointIds.length];
          const segRes = this.addSegmentBetweenPoints(a, b);
          if (!segRes.ok || !segRes.segmentId) throw new Error(segRes.message ?? "线段创建失败");
          segmentIds.push(segRes.segmentId);
        }

        const composite = createComposite({
          children: [...pointIds, ...segmentIds],
          ownsPoints: true,
          ownedPointIds: [...pointIds],
          templateKey,
        });

        this.scene.composites[composite.id] = composite;
        this.selectedId = composite.id;
        this.recomputeDeterministicRelations();
        this.bumpSceneRevision();

        return { ok: true, id: composite.id, message: "已创建组合图形" };
      } catch (e: any) {
        return { ok: false, message: e?.message ?? "创建组合图形失败" };
      }
    },

    createCompositeFromTemplate(templateKey: CompositeTemplateKey, params?: Partial<CompositeTemplateParams>): StorageResult {
      try {
        const format = (n: number) => n.toFixed(3);

        type TemplateDef = {
          points: { x: number; y: number }[];
          edges?: [number, number][];
          circles?: { centerIdx: number; radiusIdx: number }[];
          relations?: { type: RelationType; segmentIndexes?: number[]; circleIndexes?: number[]; pointIndexes?: number[] }[];
          label: string;
        };

        const rotatePoint = (pt: { x: number; y: number }, deg: number) => {
          const rad = (deg * Math.PI) / 180;
          const cos = Math.cos(rad);
          const sin = Math.sin(rad);
          return { x: pt.x * cos - pt.y * sin, y: pt.x * sin + pt.y * cos };
        };

        const builders: Record<CompositeTemplateKey, (p?: Partial<CompositeTemplateParams>) => TemplateDef> = {
          right_triangle: (p) => {
            const base = ensurePositive(p?.base ?? p?.width, 4);
            const height = ensurePositive(p?.height, 2.5);
            return {
              points: [
                { x: -base / 2, y: 0 },
                { x: base / 2, y: 0 },
                { x: -base / 2, y: height },
              ],
              edges: [
                [0, 1],
                [1, 2],
                [2, 0],
              ],
              label: "直角三角形",
            };
          },
          rectangle: (p) => {
            const width = ensurePositive(p?.width, 4);
            const height = ensurePositive(p?.height, 2);
            return {
              points: [
                { x: -width / 2, y: -height / 2 },
                { x: width / 2, y: -height / 2 },
                { x: width / 2, y: height / 2 },
                { x: -width / 2, y: height / 2 },
              ],
              edges: [
                [0, 1],
                [1, 2],
                [2, 3],
                [3, 0],
              ],
              label: "矩形",
            };
          },
          isosceles_triangle: (p) => {
            const base = ensurePositive(p?.base ?? p?.width, 4);
            const height = ensurePositive(p?.height, 2.5);
            return {
              points: [
                { x: -base / 2, y: 0 },
                { x: base / 2, y: 0 },
                { x: 0, y: height },
              ],
              edges: [
                [0, 1],
                [1, 2],
                [2, 0],
              ],
              label: "等腰三角形",
            };
          },
          equilateral_triangle: (p) => {
            const side = ensurePositive(p?.side, 3);
            const h = (Math.sqrt(3) / 2) * side;
            return {
              points: [
                { x: -side / 2, y: 0 },
                { x: side / 2, y: 0 },
                { x: 0, y: h },
              ],
              edges: [
                [0, 1],
                [1, 2],
                [2, 0],
              ],
              label: "等边三角形",
            };
          },
          square: (p) => {
            const side = ensurePositive(p?.side ?? p?.width, 3);
            return {
              points: [
                { x: -side / 2, y: -side / 2 },
                { x: side / 2, y: -side / 2 },
                { x: side / 2, y: side / 2 },
                { x: -side / 2, y: side / 2 },
              ],
              edges: [
                [0, 1],
                [1, 2],
                [2, 3],
                [3, 0],
              ],
              label: "正方形",
            };
          },
          parallelogram: (p) => {
            const width = ensurePositive(p?.width, 4);
            const height = ensurePositive(p?.height, 2);
            const offset = ensurePositive(p?.offset, 1);
            return {
              points: [
                { x: -width / 2, y: -height / 2 },
                { x: width / 2, y: -height / 2 },
                { x: width / 2 + offset, y: height / 2 },
                { x: -width / 2 + offset, y: height / 2 },
              ],
              edges: [
                [0, 1],
                [1, 2],
                [2, 3],
                [3, 0],
              ],
              label: "平行四边形",
            };
          },
          trapezoid_isosceles: (p) => {
            const base = ensurePositive(p?.base ?? p?.width, 5);
            const top = ensurePositive(p?.top, 3);
            const height = ensurePositive(p?.height, 2);
            const halfBase = base / 2;
            const halfTop = top / 2;
            return {
              points: [
                { x: -halfBase, y: -height / 2 },
                { x: halfBase, y: -height / 2 },
                { x: halfTop, y: height / 2 },
                { x: -halfTop, y: height / 2 },
              ],
              edges: [
                [0, 1],
                [1, 2],
                [2, 3],
                [3, 0],
              ],
              label: "等腰梯形",
            };
          },
          trapezoid_right: (p) => {
            const base = ensurePositive(p?.base ?? p?.width, 5);
            const top = ensurePositive(p?.top, 3);
            const height = ensurePositive(p?.height, 2);
            const halfBase = base / 2;
            return {
              points: [
                { x: -halfBase, y: -height / 2 },
                { x: halfBase, y: -height / 2 },
                { x: halfBase, y: height / 2 },
                { x: halfBase - top, y: height / 2 },
              ],
              edges: [
                [0, 1],
                [1, 2],
                [2, 3],
                [3, 0],
              ],
              label: "直角梯形",
            };
          },
          triangle_2s1a: (p) => {
            const sideA = ensurePositive(p?.sideA ?? p?.width ?? p?.base, 4);
            const sideB = ensurePositive(p?.sideB ?? p?.side ?? 3, 3);
            const angle = Math.min(Math.max(Number(p?.angleDeg ?? 60), 1), 179);
            const rad = (angle * Math.PI) / 180;

            const p0 = { x: 0, y: 0 };
            const p1 = { x: sideA, y: 0 };
            const p2 = { x: sideB * Math.cos(rad), y: sideB * Math.sin(rad) };

            return {
              points: [p0, p1, p2],
              edges: [
                [0, 1],
                [1, 2],
                [2, 0],
              ],
              label: "两边一角三角形",
            };
          },
          circle_chord: (p) => {
            const radius = ensurePositive(p?.radius ?? p?.side ?? p?.width, 3);
            const rawChord = ensurePositive(p?.chord ?? p?.base, radius * 1.3);
            const chord = Math.min(rawChord, radius * 2 - 0.01);
            const halfChord = chord / 2;
            const y = Math.sqrt(Math.max(radius * radius - halfChord * halfChord, 0.0001));
            const angle = Number.isFinite(p?.angleDeg) ? (p?.angleDeg as number) : 0;

            const center = { x: 0, y: 0 };
            const radiusPt = rotatePoint({ x: radius, y: 0 }, angle);
            const chordA = rotatePoint({ x: -halfChord, y }, angle);
            const chordB = rotatePoint({ x: halfChord, y }, angle);

            return {
              points: [center, radiusPt, chordA, chordB],
              edges: [
                [2, 3],
                [0, 2],
                [0, 3],
              ],
              circles: [{ centerIdx: 0, radiusIdx: 1 }],
              label: "圆 + 弦",
            };
          },
          circle_tangent: (p) => {
            const radius = ensurePositive(p?.radius ?? p?.side ?? p?.width, 3);
            const tangentLength = ensurePositive(p?.tangentLength ?? p?.base ?? radius * 2, radius * 2);
            const halfLen = tangentLength / 2;
            const angle = Number.isFinite(p?.angleDeg) ? (p?.angleDeg as number) : 0;

            const center = { x: 0, y: 0 };
            const radiusPt = rotatePoint({ x: radius, y: 0 }, angle);
            const tangentPt = rotatePoint({ x: 0, y: radius }, angle);
            const tanA = rotatePoint({ x: -halfLen, y: radius }, angle);
            const tanB = rotatePoint({ x: halfLen, y: radius }, angle);

            return {
              points: [center, radiusPt, tangentPt, tanA, tanB],
              edges: [
                [0, 1],
                [0, 2],
                [3, 4],
              ],
              circles: [{ centerIdx: 0, radiusIdx: 1 }],
              relations: [
                {
                  type: "tangent",
                  segmentIndexes: [2],
                  circleIndexes: [0],
                },
              ],
              label: "圆 + 切线",
            };
          },
        };

        const builder = builders[templateKey];
        if (!builder) return { ok: false, message: "未知模板" };

        const template = builder(params);

        const pointIds: string[] = [];
        for (const p of template.points) {
          const res = this.addPointFromInput(format(p.x), format(p.y));
          if (!res.ok || !res.pointId) throw new Error(res.message ?? "点创建失败");
          pointIds.push(res.pointId);
        }

        const segmentIds: string[] = [];
        for (const [aIdx, bIdx] of template.edges ?? []) {
          const pa = pointIds[aIdx];
          const pb = pointIds[bIdx];
          if (!pa || !pb) continue;
          const segRes = this.addSegmentBetweenPoints(pa, pb);
          if (!segRes.ok || !segRes.segmentId) throw new Error(segRes.message ?? "线段创建失败");
          segmentIds.push(segRes.segmentId);
        }

        const circleIds: string[] = [];
        for (const c of template.circles ?? []) {
          const centerId = pointIds[c.centerIdx];
          const radiusId = pointIds[c.radiusIdx];
          if (!centerId || !radiusId) continue;
          const res = this.addCircleFromPoints(centerId, radiusId);
          if (!res.ok || !res.circleId) throw new Error(res.message ?? "圆创建失败");
          circleIds.push(res.circleId);
        }

        const relationIds: string[] = [];
        for (const rel of template.relations ?? []) {
          const entities: string[] = [];
          if (rel.segmentIndexes) {
            entities.push(
              ...rel.segmentIndexes
                .map((idx) => segmentIds[idx])
                .filter((id): id is string => Boolean(id))
            );
          }
          if (rel.circleIndexes) {
            entities.push(
              ...rel.circleIndexes
                .map((idx) => circleIds[idx])
                .filter((id): id is string => Boolean(id))
            );
          }
          if (rel.pointIndexes) {
            entities.push(
              ...rel.pointIndexes
                .map((idx) => pointIds[idx])
                .filter((id): id is string => Boolean(id))
            );
          }
          if (entities.length >= 2) {
            const rid = this.addManualRelation(rel.type as RelationType, entities);
            relationIds.push(rid);
          }
        }

        const templateParams: Record<string, number> | undefined = params
          ? Object.fromEntries(
              Object.entries(params).filter(([, v]) => Number.isFinite(v)) as [string, number][]
            )
          : undefined;

        const composite = createComposite({
          children: [...pointIds, ...segmentIds, ...circleIds, ...relationIds],
          ownsPoints: true,
          ownedPointIds: [...pointIds],
          templateKey,
          templateParams,
        });

        this.scene.composites[composite.id] = composite;
        this.selectedId = composite.id;
        this.recomputeDeterministicRelations();
        this.bumpSceneRevision();

        return {
          ok: true,
          id: composite.id,
          message: `已创建${template.label}`,
        };
      } catch (e: any) {
        return { ok: false, message: e?.message ?? "创建组合图形失败" };
      }
    },

    /**
     * 交互式组合图形：使用现有点或新点（已创建）围成多边形，自动补边并生成组合。
     */
    createCompositeFromPointIds(
      pointIds: string[],
      label: string = "组合图形",
      options?: { ownedPointIds?: string[] }
    ): StorageResult {
      if (!Array.isArray(pointIds) || pointIds.length < 3) {
        return { ok: false, message: "至少需要 3 个点" };
      }

      try {
        const segmentIds: string[] = [];
        for (let i = 0; i < pointIds.length; i++) {
          const a = pointIds[i];
          const b = pointIds[(i + 1) % pointIds.length];
          const segRes = this.addSegmentBetweenPoints(a, b);
          if (!segRes.ok || !segRes.segmentId) {
            throw new Error(segRes.message ?? "线段创建失败");
          }
          segmentIds.push(segRes.segmentId);
        }

        const ownedPointIds = (options?.ownedPointIds ?? []).filter((id) => pointIds.includes(id));
        const composite = createComposite({
          children: [...pointIds, ...segmentIds],
          ownsPoints: ownedPointIds.length > 0,
          ownedPointIds: ownedPointIds.length > 0 ? [...ownedPointIds] : undefined,
          templateKey: "custom_polygon",
          label,
        });

        this.scene.composites[composite.id] = composite;
        this.selectedId = composite.id;
        this.recomputeDeterministicRelations();
        this.bumpSceneRevision();

        return { ok: true, id: composite.id, message: "已创建组合图形" };
      } catch (e: any) {
        return { ok: false, message: e?.message ?? "创建组合图形失败" };
      }
    },

    appendSampleSceneForAI(): StorageResult {
      try {
        const pA = this.addPointFromInput("-2", "0");
        if (!pA.ok || !pA.pointId) throw new Error(pA.message ?? "示例点 A 创建失败");

        const pB = this.addPointFromInput("2", "0");
        if (!pB.ok || !pB.pointId) throw new Error(pB.message ?? "示例点 B 创建失败");

        const pC = this.addPointFromInput("0", "1.5");
        if (!pC.ok || !pC.pointId) throw new Error(pC.message ?? "示例点 C 创建失败");

        const sAB = this.addSegmentBetweenPoints(pA.pointId, pB.pointId);
        if (!sAB.ok) throw new Error(sAB.message ?? "示例线段 AB 创建失败");

        const sAC = this.addSegmentBetweenPoints(pA.pointId, pC.pointId);
        if (!sAC.ok) throw new Error(sAC.message ?? "示例线段 AC 创建失败");

        const sBC = this.addSegmentBetweenPoints(pB.pointId, pC.pointId);
        if (!sBC.ok) throw new Error(sBC.message ?? "示例线段 BC 创建失败");

        this.recomputeDeterministicRelations();
        this.bumpSceneRevision();
        return { ok: true, message: "已追加示例三角形场景" };
      } catch (e: any) {
        return { ok: false, message: e?.message ?? "追加示例场景失败" };
      }
    },

    clearAIResult() {
      this.aiStatus = "idle";
      this.aiResult = null;
      this.aiError = null;
      this.aiMeta = { ...this.aiMeta, durationMs: null, usedMock: null };
    },

    setAIOptions(partial: Partial<AiOptions>) {
      const next: AiOptions = { ...this.aiOptions };

      if (typeof partial.allowMockFallback === "boolean") {
        next.allowMockFallback = partial.allowMockFallback;
      }

      if (typeof partial.maxRetry === "number") {
        const value = Math.floor(partial.maxRetry);
        if (Number.isFinite(value) && value > 0) {
          next.maxRetry = value;
        }
      }

      this.aiOptions = next;
      persistAiOptions(next);
    },

    resetAIOptionsToDefaults() {
      this.aiOptions = { ...this.aiOptionsDefaults };
      persistAiOptions(this.aiOptions);
    },

    async runAIReasoning(question?: string) {
      this.aiStatus = "pending";
      this.aiError = null;
      this.aiMeta = { ...this.aiMeta, durationMs: null, usedMock: null };

      const runtime = getReasonerRuntimeInfo();
      const startedAt = typeof performance !== "undefined" ? performance.now() : null;

      try {
        const req: ReasoningRequestV1 = {
          version: "VG_REASON_REQ_V1",
          scene: exportSceneV1(this.scene),
          question,
        };

        this.aiResult = await runReasoningWithFallback(req, {
          allowMockFallback: this.aiOptions.allowMockFallback,
          maxRetry: this.aiOptions.maxRetry,
        });
        this.aiStatus = "success";

        const durationMs = startedAt !== null ? Math.round(performance.now() - startedAt) : null;
        this.aiMeta = {
          durationMs,
          endpoint: runtime.endpoint ?? null,
          mode: runtime.mode,
          usedMock: runtime.mode === "mock" || runtime.mode === "mock-only" ? true : runtime.mode === "api" ? false : null,
        };
      } catch (e: any) {
        this.aiStatus = "error";
        const statusText = e instanceof ReasonerApiError || e?.status ? `状态 ${e.status}${e.statusText ? ` ${e.statusText}` : ""}` : "";
        const body = e?.bodySnippet ? ` | body: ${e.bodySnippet}` : "";
        const merged = e?.message ?? String(e);
        this.aiError = `${merged}${statusText || body ? ` (${[statusText, body].filter(Boolean).join("")})` : ""}`;
        this.aiMeta = {
          durationMs: null,
          endpoint: runtime.endpoint ?? null,
          mode: runtime.mode,
          usedMock: null,
        };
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
        if (stored) stored.source = "ai";
      }

      this.bumpSceneRevision();
    },
  },
});
