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
import { getReasonerRuntimeInfo, ReasonerApiError, runReasoningWithFallback } from "@/ai/reasoner";
import { validateReasoningResult } from "@/ui/utils/validateReasoningResult";
import { createComposite } from "@/core/geometry/composite";
import type {
  ReasoningRequestV1,
  ReasoningResultV1,
  ExportRelation,
  EntityRef,
} from "@/ai/contracts";
import type { ExportedSceneV1 } from "@/ai/contracts";

import { VG_SAVE_V1, nowIso, type PersistedViewStateV1, type SavedRecordV1, type SavedPayloadV1 } from "@/storage/types";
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

export const COMPOSITE_TEMPLATE_LABELS: Record<CompositeTemplateKey, string> = {
  right_triangle: "直角三角形",
  rectangle: "矩形",
  isosceles_triangle: "等腰三角形",
  equilateral_triangle: "等边三角形",
  square: "正方形",
  parallelogram: "平行四边形",
  trapezoid_isosceles: "等腰梯形",
  trapezoid_right: "直角梯形",
  triangle_2s1a: "两边一角三角形",
  circle_chord: "圆 + 弦",
  circle_tangent: "圆 + 切线",
};

export function templateLabel(key?: string | null): string | undefined {
  if (!key) return undefined;
  if (key === "custom_polygon") return "自定义多边形";
  return COMPOSITE_TEMPLATE_LABELS[key as CompositeTemplateKey];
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

function deepClone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

type ViewSnapshot = {
  center: { x: number; y: number };
  zoom: number;
  viewMode: "plain" | "grid";
};

type HistoryEntry = {
  scene: GeometryScene;
  nextIdCounter: number;
  nextLabelIndex: number;
  selectedId: string | null;
  currentTool: GeometryTool;
  autoIntersectionPointIds: string[];
  view: ViewSnapshot;
};

type HistoryOptions = { skipHistory?: boolean };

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

const AUTOSAVE_KEY = "vg:autosave:v1";

function readAutosave(): SavedRecordV1 | null {
  try {
    const raw = localStorage.getItem(AUTOSAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    if (parsed.version !== VG_SAVE_V1) return null;
    if (typeof parsed.id !== "string" || typeof parsed.name !== "string") return null;
    if (typeof parsed.createdAt !== "string" || typeof parsed.updatedAt !== "string") return null;
    if (!parsed.payload || typeof parsed.payload !== "object") return null;
    return parsed as SavedRecordV1;
  } catch {
    return null;
  }
}

function writeAutosave(record: SavedRecordV1): void {
  try {
    localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(record));
  } catch {
    // ignore persistence errors
  }
}

function clearAutosave(): void {
  try {
    localStorage.removeItem(AUTOSAVE_KEY);
  } catch {
    // ignore
  }
}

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

const AUTOSAVE_DEBOUNCE_MS = 800;

// ✅ Export JSON 版本
const VG_EXPORT_V1 = "VG_SCENE_EXPORT_V1";

function coerceNumber(v: any, fallback: number): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

const INTERSECTION_EPS = 1e-6;

type XY = { x: number; y: number };

function almostSamePoint(a: XY, b: XY, eps = INTERSECTION_EPS): boolean {
  return Math.hypot(a.x - b.x, a.y - b.y) <= eps;
}

function circleRadius(circle: Circle): number {
  return Math.abs(circle.radius);
}

function segmentCircleIntersectionPoints(
  seg: Segment,
  circle: Circle,
  scene: GeometryScene,
  eps = INTERSECTION_EPS
): XY[] {
  const p1 = scene.points[seg.startPointId];
  const p2 = scene.points[seg.endPointId];
  const center = scene.points[circle.centerPointId];
  if (!p1 || !p2 || !center) return [];

  const d = { x: p2.x - p1.x, y: p2.y - p1.y };
  const f = { x: p1.x - center.x, y: p1.y - center.y };
  const r = circleRadius(circle);

  const a = d.x * d.x + d.y * d.y;
  if (a <= eps) return [];

  const b = 2 * (f.x * d.x + f.y * d.y);
  const c = f.x * f.x + f.y * f.y - r * r;

  const disc = b * b - 4 * a * c;
  if (disc < -eps) return [];

  const results: XY[] = [];
  const sqrtDisc = Math.sqrt(Math.max(disc, 0));
  const t1 = (-b - sqrtDisc) / (2 * a);
  const t2 = (-b + sqrtDisc) / (2 * a);
  const candidates = [t1, t2];

  for (const t of candidates) {
    if (t < -eps || t > 1 + eps) continue;
    const pt = { x: p1.x + t * d.x, y: p1.y + t * d.y };
    results.push(pt);
  }

  return results;
}

function circleCircleIntersectionPoints(
  c1: Circle,
  c2: Circle,
  scene: GeometryScene,
  eps = INTERSECTION_EPS
): XY[] {
  const p1 = scene.points[c1.centerPointId];
  const p2 = scene.points[c2.centerPointId];
  if (!p1 || !p2) return [];

  const r1 = circleRadius(c1);
  const r2 = circleRadius(c2);
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const d = Math.hypot(dx, dy);

  // 重合或间隔太远/包裹不交
  if (d < eps && Math.abs(r1 - r2) < eps) return [];
  if (d > r1 + r2 + eps) return [];
  if (d < Math.abs(r1 - r2) - eps) return [];
  if (d < eps) return [];

  const a = (r1 * r1 - r2 * r2 + d * d) / (2 * d);
  const hSq = r1 * r1 - a * a;
  if (hSq < -eps) return [];
  const h = Math.sqrt(Math.max(hSq, 0));

  const xm = p1.x + (a * dx) / d;
  const ym = p1.y + (a * dy) / d;

  const rx = (-dy * (h / d));
  const ry = (dx * (h / d));

  if (h <= eps) {
    return [{ x: xm, y: ym }];
  }

  return [
    { x: xm + rx, y: ym + ry },
    { x: xm - rx, y: ym - ry },
  ];
}

function segmentIntersectionPoint(
  s1: Segment,
  s2: Segment,
  scene: GeometryScene,
  eps = INTERSECTION_EPS
): XY | null {
  if (
    s1.startPointId === s2.startPointId ||
    s1.startPointId === s2.endPointId ||
    s1.endPointId === s2.startPointId ||
    s1.endPointId === s2.endPointId
  ) {
    return null;
  }

  const p = scene.points[s1.startPointId];
  const p2 = scene.points[s1.endPointId];
  const q = scene.points[s2.startPointId];
  const q2 = scene.points[s2.endPointId];
  if (!p || !p2 || !q || !q2) return null;

  const r = { x: p2.x - p.x, y: p2.y - p.y };
  const s = { x: q2.x - q.x, y: q2.y - q.y };

  const denom = r.x * s.y - r.y * s.x;
  if (Math.abs(denom) <= eps) return null;

  const qp = { x: q.x - p.x, y: q.y - p.y };
  const t = (qp.x * s.y - qp.y * s.x) / denom;
  const u = (qp.x * r.y - qp.y * r.x) / denom;

  if (t < -eps || t > 1 + eps) return null;
  if (u < -eps || u > 1 + eps) return null;

  const candidate = { x: p.x + t * r.x, y: p.y + t * r.y };
  const endpoints = [p, p2, q, q2];
  if (endpoints.some((pt) => almostSamePoint(pt, candidate, eps))) return null;

  return candidate;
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

const API_DEFAULTS = {
  allowMockFallback: true,
  maxRetry: 1,
};

let autosaveTimer: ReturnType<typeof setTimeout> | null = null;
let pendingAutosave: SavedRecordV1 | null = null;

export const useGeometryStore = defineStore("geometry", {
  state: () => ({
    scene: createEmptyScene(),
    nextLabelIndex: 0,
    nextIdCounter: 0,
    currentTool: "point" as GeometryTool,
    selectedId: null as string | null,
    sceneRevision: 0,
    autoIntersectionPointIds: new Set<string>(),

    history: {
      undoStack: [] as HistoryEntry[],
      redoStack: [] as HistoryEntry[],
      maxSize: 100,
    },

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

  getters: {
    canUndo: (state) => state.history.undoStack.length > 0,
    canRedo: (state) => state.history.redoStack.length > 0,
  },

  actions: {
    createHistoryEntry(): HistoryEntry {
      const viewStore = useViewStore();
      return {
        scene: deepClone(this.scene),
        nextIdCounter: this.nextIdCounter,
        nextLabelIndex: this.nextLabelIndex,
        selectedId: this.selectedId,
        currentTool: this.currentTool,
        autoIntersectionPointIds: Array.from(this.autoIntersectionPointIds),
        view: {
          center: { ...viewStore.center },
          zoom: viewStore.zoom,
          viewMode: viewStore.viewMode,
        },
      };
    },

    pushHistorySnapshot(options?: HistoryOptions) {
      if (options?.skipHistory) return;
      const entry = this.createHistoryEntry();
      this.history.undoStack.push(entry);
      if (this.history.undoStack.length > this.history.maxSize) {
        this.history.undoStack.shift();
      }
      this.history.redoStack = [];
    },

    applyHistoryEntry(entry: HistoryEntry) {
      const keepSelected = this.selectedId;
      this.scene = deepClone(entry.scene);
      this.nextIdCounter = entry.nextIdCounter;
      this.nextLabelIndex = entry.nextLabelIndex;
      this.autoIntersectionPointIds = new Set(entry.autoIntersectionPointIds);

      const viewStore = useViewStore();
      viewStore.setView({ ...entry.view.center }, entry.view.zoom);
      viewStore.setViewMode(entry.view.viewMode);

      // 保持当前工具与选中项；如果选中项已不存在则清空
      if (keepSelected && !this.scene.points[keepSelected] && !this.scene.segments[keepSelected] && !this.scene.circles[keepSelected] && !this.scene.relations[keepSelected] && !this.scene.composites[keepSelected]) {
        this.selectedId = null;
      }

      this.bumpSceneRevision();
    },

    capturePayload(): SavedPayloadV1 {
      const viewStore = useViewStore();
      return {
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
    },

    scheduleAutosave() {
      const previous = readAutosave();
      const createdAt = previous?.createdAt ?? nowIso();
      const record: SavedRecordV1 = {
        version: VG_SAVE_V1,
        id: previous?.id ?? "autosave",
        name: previous?.name ?? "自动保存",
        createdAt,
        updatedAt: nowIso(),
        payload: this.capturePayload(),
      };

      pendingAutosave = record;
      if (autosaveTimer) clearTimeout(autosaveTimer);
      autosaveTimer = setTimeout(() => {
        if (!pendingAutosave) return;
        writeAutosave(pendingAutosave);
        safeSetLastOpened(pendingAutosave.id);
        this.lastOpenedId = pendingAutosave.id;
        autosaveTimer = null;
      }, AUTOSAVE_DEBOUNCE_MS);
    },

    flushAutosave(immediate?: boolean) {
      if (autosaveTimer) {
        clearTimeout(autosaveTimer);
        autosaveTimer = null;
      }
      const record = pendingAutosave ?? {
        version: VG_SAVE_V1,
        id: "autosave",
        name: "自动保存",
        createdAt: nowIso(),
        updatedAt: nowIso(),
        payload: this.capturePayload(),
      };
      pendingAutosave = record;
      if (immediate) {
        writeAutosave(record);
        safeSetLastOpened(record.id);
        this.lastOpenedId = record.id;
      } else {
        writeAutosave(record);
        safeSetLastOpened(record.id);
        this.lastOpenedId = record.id;
      }
    },

    undo(): { ok: boolean; message?: string } {
      if (this.history.undoStack.length === 0) {
        return { ok: false, message: "无可撤销的记录" };
      }

      const redoEntry = this.createHistoryEntry();
      const target = this.history.undoStack.pop();
      if (!target) {
        return { ok: false, message: "撤销失败" };
      }

      this.history.redoStack.push(redoEntry);
      this.applyHistoryEntry(target);
      return { ok: true };
    },

    redo(): { ok: boolean; message?: string } {
      if (this.history.redoStack.length === 0) {
        return { ok: false, message: "无可重做的记录" };
      }

      const undoEntry = this.createHistoryEntry();
      const target = this.history.redoStack.pop();
      if (!target) {
        return { ok: false, message: "重做失败" };
      }

      this.history.undoStack.push(undoEntry);
      this.applyHistoryEntry(target);
      return { ok: true };
    },

    setCurrentTool(tool: GeometryTool) {
      this.currentTool = tool;
    },

    addPoint(p: Point) {
      this.scene.points[p.id] = p;
    },

    addPointAtWorldPosition(x: number, y: number, options?: HistoryOptions): AddPointResult {
      this.pushHistorySnapshot(options);
      const xExpr = x.toFixed(3);
      const yExpr = y.toFixed(3);
      return this.addPointFromInput(xExpr, yExpr, { skipHistory: true });
    },

    updatePointPosition(pointId: string, x: number, y: number, options?: HistoryOptions) {
      const p = this.scene.points[pointId];
      if (!p) return;

      this.pushHistorySnapshot(options);

      p.x = x;
      p.y = y;

      const xExpr = x.toFixed(3);
      const yExpr = y.toFixed(3);

      p.xExpr = xExpr;
      p.yExpr = yExpr;
      p.xEval = makeParsedExpressionFallback(xExpr, x);
      p.yEval = makeParsedExpressionFallback(yExpr, y);
    },

    addPointFromInput(xExpr: string, yExpr: string, options?: HistoryOptions): AddPointResult {
      const xRes = parseSimpleExpr(xExpr);
      if (!xRes.ok || xRes.value === undefined) {
        return { ok: false, message: `x 坐标解析失败：${xRes.message ?? ""}` };
      }

      const yRes = parseSimpleExpr(yExpr);
      if (!yRes.ok || yRes.value === undefined) {
        return { ok: false, message: `y 坐标解析失败：${yRes.message ?? ""}` };
      }

      this.pushHistorySnapshot(options);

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
      yExpr: string,
      options?: HistoryOptions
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

      this.pushHistorySnapshot(options);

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

    renamePoint(pointId: string, nextLabel: string, options?: HistoryOptions): UpdatePointResult {
      const point = this.scene.points[pointId];
      if (!point) return { ok: false, message: "点不存在" };

      const trimmed = (nextLabel ?? "").trim();
      if (!trimmed) return { ok: false, message: "名称不能为空" };

      const duplicate = Object.values(this.scene.points).find(
        (p) => p.id !== pointId && (p.label ?? "").toLowerCase() === trimmed.toLowerCase()
      );
      if (duplicate) {
        return { ok: false, message: `已存在同名点：${trimmed}` };
      }

      this.pushHistorySnapshot(options);

      const prevLabel = point.label;
      point.label = trimmed;

      for (const seg of Object.values(this.scene.segments)) {
        const a = this.scene.points[seg.startPointId];
        const b = this.scene.points[seg.endPointId];
        if (!a || !b || !prevLabel) continue;

        if (a.id === pointId && seg.label === `${prevLabel}${b.label ?? "P"}`) {
          seg.label = `${trimmed}${b.label ?? "P"}`;
        } else if (b.id === pointId && seg.label === `${a.label ?? "P"}${prevLabel}`) {
          seg.label = `${a.label ?? "P"}${trimmed}`;
        }
      }

      this.bumpSceneRevision();
      return { ok: true };
    },

    addLineFromInput(
      x1: string,
      y1: string,
      x2: string,
      y2: string,
      options?: HistoryOptions
    ): AddLineResult {
      const p1Res = this.addPointFromInput(x1, y1, { skipHistory: true });
      if (!p1Res.ok || !p1Res.pointId) {
        return { ok: false, message: p1Res.message ?? "起点创建失败" };
      }

      const p2Res = this.addPointFromInput(x2, y2, { skipHistory: true });
      if (!p2Res.ok || !p2Res.pointId) {
        return { ok: false, message: p2Res.message ?? "终点创建失败" };
      }

      this.pushHistorySnapshot(options);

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
      options?: { ownedPointIds?: string[]; style?: Segment['style']; drawMode?: Segment['drawMode']; spanFactor?: number; source?: string; skipHistory?: boolean }
    ): AddLineResult {
      if (startPointId === endPointId) {
        return { ok: false, message: "起点和终点不能是同一个点" };
      }

      const p1 = this.scene.points[startPointId];
      const p2 = this.scene.points[endPointId];
      if (!p1 || !p2) {
        return { ok: false, message: "线段端点不存在" };
      }

      this.pushHistorySnapshot(options);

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
        style: options?.style,
        drawMode: options?.drawMode,
        spanFactor: options?.spanFactor,
        source: options?.source,
      };

      this.scene.segments[id] = segment;

      this.recomputeDeterministicRelations();
      this.bumpSceneRevision();
      return { ok: true, segmentId: id };
    },

    addCircleFromInput(
      cxExpr: string,
      cyExpr: string,
      rExpr: string,
      options?: { skipRecompute?: boolean; ownedPointIds?: string[]; skipHistory?: boolean }
    ): AddCircleResult {
      const centerRes = this.addPointFromInput(cxExpr, cyExpr, { skipHistory: true });
      if (!centerRes.ok || !centerRes.pointId) {
        return { ok: false, message: centerRes.message ?? "圆心创建失败" };
      }

      const rRes = parseSimpleExpr(rExpr);
      if (!rRes.ok || rRes.value === undefined) {
        return { ok: false, message: `半径解析失败：${rRes.message ?? ""}` };
      }
      if (rRes.value <= 0) return { ok: false, message: "半径必须为正数" };

      this.pushHistorySnapshot(options);

      const id = makeId("C", this.nextIdCounter++);
      const ownedPointIds = (options?.ownedPointIds ?? []).filter((pid) => pid === centerRes.pointId || pid === radiusRes.pointId);

      const circle: Circle = {
        id,
        type: "circle",
        label: undefined,
        centerPointId: centerRes.pointId,
        radiusExpr: rExpr,
        radiusEval: makeParsedExpressionFallback(rExpr, rRes.value),
        radius: rRes.value,
        ownedPointIds: ownedPointIds.length > 0 ? [...new Set(ownedPointIds)] : undefined,
      };

      this.scene.circles[id] = circle;

      if (!options?.skipRecompute) {
        this.recomputeDeterministicRelations();
      }

      this.bumpSceneRevision();
      return { ok: true, circleId: id };
    },

    addCircleFromPoints(
      centerPointId: string,
      radiusPointId: string,
      options?: { ownedPointIds?: string[]; skipRecompute?: boolean; skipHistory?: boolean }
    ): AddCircleResult {
      if (centerPointId === radiusPointId) {
        return { ok: false, message: "圆心和圆上点不能是同一个点" };
      }

      const center = this.scene.points[centerPointId];
      const rp = this.scene.points[radiusPointId];
      if (!center || !rp) return { ok: false, message: "圆心或圆上点不存在" };

      const r = Math.hypot(rp.x - center.x, rp.y - center.y);
      if (!Number.isFinite(r) || r <= 0) return { ok: false, message: "半径必须为正数" };

      this.pushHistorySnapshot(options);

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

      if (!options?.skipRecompute) {
        this.recomputeDeterministicRelations();
      }

      this.bumpSceneRevision();
      return { ok: true, circleId: id };
    },

    addManualRelation(relationType: RelationType, entityIds: string[], options?: HistoryOptions) {
      this.pushHistorySnapshot(options);
      const rel = createRelation({ relationType, entityIds, source: "manual" });
      this.scene.relations[rel.id] = rel;
      this.bumpSceneRevision();
      return rel.id;
    },

    deletePointAndDependents(pointId: string): Set<string> {
      const deleted = new Set<string>();
      const point = this.scene.points[pointId];
      if (!point) return deleted;

      this.autoIntersectionPointIds.delete(pointId);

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
        const src = rel.source ?? (rel as any).source;
        if (src === "deterministic" || src === "deterministic-composite") continue;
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

    deleteElementById(targetId: string, options?: HistoryOptions): DeleteResult {
      const exists =
        Boolean(this.scene.points[targetId]) ||
        Boolean(this.scene.segments[targetId]) ||
        Boolean(this.scene.circles[targetId]) ||
        Boolean(this.scene.relations[targetId]) ||
        Boolean(this.scene.composites[targetId]);

      if (!exists) {
        return { ok: false, message: "未找到要删除的图元" };
      }

      this.pushHistorySnapshot(options);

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
      this.autoCreateIntersectionPoints();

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

    autoCreateIntersectionPoints(): number {
      const autoSet = this.autoIntersectionPointIds;
      const segments = Object.values(this.scene.segments);
      const circles = Object.values(this.scene.circles);
      const pending: XY[] = [];

      const existingAutoEntries = Object.entries(this.scene.points).filter(
        ([id, p]) => p.source === "auto-intersection" || autoSet.has(id)
      );
      const reused: { id: string; pt: XY }[] = [];
      const matchedExisting = new Set<string>();

      const matchExisting = (candidate: XY) => {
        for (const [id, p] of existingAutoEntries) {
          if (matchedExisting.has(id)) continue;
          if (almostSamePoint(p, candidate)) {
            matchedExisting.add(id);
            reused.push({ id, pt: candidate });
            return true;
          }
        }
        return false;
      };

      const hasPointNearby = (candidate: XY) => {
        for (const p of Object.values(this.scene.points)) {
          if (almostSamePoint(p, candidate)) return true;
        }
        for (const p of pending) {
          if (almostSamePoint(p, candidate)) return true;
        }
        return false;
      };

      for (let i = 0; i < segments.length; i++) {
        for (let j = i + 1; j < segments.length; j++) {
          const inter = segmentIntersectionPoint(segments[i], segments[j], this.scene);
          if (!inter) continue;
          if (matchExisting(inter)) continue;
          if (hasPointNearby(inter)) continue;
          pending.push(inter);
        }
      }

      for (const seg of segments) {
        for (const c of circles) {
          const inters = segmentCircleIntersectionPoints(seg, c, this.scene);
          for (const pt of inters) {
            if (matchExisting(pt)) continue;
            if (hasPointNearby(pt)) continue;
            pending.push(pt);
          }
        }
      }

      for (let i = 0; i < circles.length; i++) {
        for (let j = i + 1; j < circles.length; j++) {
          const inters = circleCircleIntersectionPoints(circles[i], circles[j], this.scene);
          for (const pt of inters) {
            if (matchExisting(pt)) continue;
            if (hasPointNearby(pt)) continue;
            pending.push(pt);
          }
        }
      }

      for (const { id, pt } of reused) {
        const xExpr = pt.x.toFixed(3);
        const yExpr = pt.y.toFixed(3);
        const prev = this.scene.points[id];
        if (!prev) continue;
        this.scene.points[id] = {
          ...prev,
          x: pt.x,
          y: pt.y,
          xExpr,
          yExpr,
          xEval: makeParsedExpressionFallback(xExpr, pt.x),
          yEval: makeParsedExpressionFallback(yExpr, pt.y),
          source: prev.source ?? "auto-intersection",
        };
        autoSet.add(id);
      }

      for (const pt of pending) {
        const id = makeId("P", this.nextIdCounter++);
        const label = indexToLabel(this.nextLabelIndex++);
        const xExpr = pt.x.toFixed(3);
        const yExpr = pt.y.toFixed(3);

        this.scene.points[id] = {
          id,
          type: "point",
          label,
          x: pt.x,
          y: pt.y,
          xExpr,
          yExpr,
          xEval: makeParsedExpressionFallback(xExpr, pt.x),
          yEval: makeParsedExpressionFallback(yExpr, pt.y),
          source: "auto-intersection",
        };
        autoSet.add(id);
      }

      const isPointReferenced = (pid: string): boolean => {
        for (const seg of Object.values(this.scene.segments)) {
          if (seg.startPointId === pid || seg.endPointId === pid) return true;
          if (seg.ownedPointIds?.includes(pid)) return true;
        }
        for (const c of Object.values(this.scene.circles)) {
          if (c.centerPointId === pid) return true;
          if (c.ownedPointIds?.includes(pid)) return true;
        }
        for (const rel of Object.values(this.scene.relations)) {
          const src = rel.source ?? (rel as any).source;
          if (src === "deterministic" || src === "deterministic-composite") continue;
          if (rel.entityIds.includes(pid)) return true;
        }
        for (const cmp of Object.values(this.scene.composites)) {
          if (cmp.children?.includes(pid) || cmp.ownedPointIds?.includes(pid)) return true;
        }
        return false;
      };

      for (const [id] of existingAutoEntries) {
        if (matchedExisting.has(id)) continue;
        if (isPointReferenced(id)) continue;
        delete this.scene.points[id];
        autoSet.delete(id);
      }

      return pending.length;
    },

    setSelectedId(id: string | null) {
      this.selectedId = id;
      // 仅选中状态改变也触发一次 autosave，避免刷新后回到旧选中项
      this.scheduleAutosave();
    },
    clearSelection() {
      this.selectedId = null;
      this.scheduleAutosave();
    },

    bumpSceneRevision() {
      this.sceneRevision++;
      this.scheduleAutosave();
    },

    applySavedRecord(rec: SavedRecordV1, options?: HistoryOptions): StorageResult {
      this.pushHistorySnapshot(options);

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
        const derived = deriveCountersFromScene(this.scene);
        this.nextIdCounter = derived.nextIdCounter;
        this.nextLabelIndex = derived.nextLabelIndex;
        this.selectedId = null;
      }

      // 3) 清 AI 状态，避免旧结果与场景不匹配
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

      safeSetLastOpened(rec.id);
      this.lastOpenedId = rec.id;
      this.bumpSceneRevision();
      return { ok: true };
    },

    restoreAutosave(): StorageResult {
      const rec = readAutosave();
      if (!rec) return { ok: false, message: "no_autosave" };
      return this.applySavedRecord(rec, { skipHistory: true });
    },

    clearAll(options?: HistoryOptions) {
      this.pushHistorySnapshot(options);

      this.scene = createEmptyScene();
      this.nextIdCounter = 0;
      this.nextLabelIndex = 0;
      this.selectedId = null;

      // 清掉 AI
      this.aiStatus = "idle";
      this.aiResult = null;
      this.aiError = null;
      this.aiMeta = { durationMs: null, endpoint: getReasonerRuntimeInfo().endpoint ?? null, mode: getReasonerRuntimeInfo().mode, usedMock: null };
      clearAutosave();
      safeClearLastOpened();
      this.lastOpenedId = null;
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

    importFromJson(jsonText: string, options?: HistoryOptions): StorageResult {
      try {
        const obj = JSON.parse(jsonText);

        // 兼容：只要有 scene 就尽量导入
        const scene: GeometryScene | undefined = obj?.scene;
        if (!scene || typeof scene !== "object") {
          return { ok: false, message: "导入失败：JSON 中缺少 scene" };
        }

        this.pushHistorySnapshot(options);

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

    // 云端存档：从导出场景结构（VG_SCENE_V1）恢复
    loadFromExportedScene(scene: ExportedSceneV1, options?: HistoryOptions): StorageResult {
      try {
        this.pushHistorySnapshot(options);

        const nextScene: GeometryScene = createEmptyScene();

        const ensureExpr = (raw: string | null | undefined, fallbackNum: number) => {
          const expr = (raw ?? "").toString().trim();
          const valRes = expr ? parseSimpleExpr(expr) : { ok: false } as const;
          const value = valRes.ok && valRes.value !== undefined ? valRes.value : fallbackNum;
          const exprText = expr || fallbackNum.toString();
          return { expr: exprText, value };
        };

        for (const p of scene.points ?? []) {
          const x = ensureExpr(p.xExpr, p.xValue);
          const y = ensureExpr(p.yExpr, p.yValue);
          nextScene.points[p.id] = {
            id: p.id,
            type: "point",
            label: p.label ?? p.id,
            xExpr: x.expr,
            yExpr: y.expr,
            xEval: makeParsedExpressionFallback(x.expr, x.value),
            yEval: makeParsedExpressionFallback(y.expr, y.value),
            x: x.value,
            y: y.value,
          } as Point;
        }

        for (const s of scene.segments ?? []) {
          if (!nextScene.points[s.p1Id] || !nextScene.points[s.p2Id]) continue;
          const a = nextScene.points[s.p1Id];
          const b = nextScene.points[s.p2Id];
          nextScene.segments[s.id] = {
            id: s.id,
            type: "segment",
            startPointId: s.p1Id,
            endPointId: s.p2Id,
            label: s.label ?? `${a.label ?? a.id}${b.label ?? b.id}`,
          } as Segment;
        }

        for (const c of scene.circles ?? []) {
          const center = nextScene.points[c.centerId];
          if (!center) continue;
          const rexpr = (c.radiusExpr ?? c.radiusValue.toString()).trim();
          const rParsed = rexpr ? parseSimpleExpr(rexpr) : { ok: false } as const;
          const radius = rParsed.ok && rParsed.value !== undefined ? rParsed.value : c.radiusValue;
          nextScene.circles[c.id] = {
            id: c.id,
            type: "circle",
            centerPointId: c.centerId,
            radiusExpr: rexpr || c.radiusValue.toString(),
            radiusEval: makeParsedExpressionFallback(rexpr || c.radiusValue.toString(), radius),
            radius,
          } as Circle;
        }

        for (const r of scene.relations ?? []) {
          const entities = (r.entities ?? []).map((eid) => {
            const idx = eid.indexOf(":");
            return idx >= 0 ? eid.slice(idx + 1) : eid;
          });
          nextScene.relations[r.id] = {
            id: r.id,
            type: "relation",
            relationType: r.type as RelationType,
            entityIds: entities,
            source: (r as any).source ?? "deterministic",
          } as Relation;
        }

        for (const cmp of scene.composites ?? []) {
          const children = Array.from(new Set([...(cmp.points ?? []), ...(cmp.segments ?? []), ...(cmp.relations ?? [])]));
          nextScene.composites[cmp.id] = {
            id: cmp.id,
            type: "composite",
            label: cmp.type,
            children,
            ownsPoints: false,
          } as CompositeShape;
        }

        this.scene = nextScene;

        const derived = deriveCountersFromScene(this.scene);
        this.nextIdCounter = derived.nextIdCounter;
        this.nextLabelIndex = derived.nextLabelIndex;
        this.selectedId = null;

        this.aiStatus = "idle";
        this.aiResult = null;
        this.aiError = null;

        this.recomputeDeterministicRelations();
        this.bumpSceneRevision();
        return { ok: true };
      } catch (e: any) {
        return { ok: false, message: e?.message ?? "云加载失败" };
      }
    },

    // ----------------------------
    // ✅ FR8 actions
    // ----------------------------
    createCompositeFromPoints(points: { x: number; y: number }[], templateKey?: string, options?: HistoryOptions): StorageResult {
      try {
        if (!Array.isArray(points) || points.length < 3) {
          return { ok: false, message: "至少需要 3 个点" };
        }

        this.pushHistorySnapshot(options);

        const format = (n: number) => n.toFixed(3);

        const pointIds: string[] = [];
        for (const p of points) {
          const res = this.addPointFromInput(format(p.x), format(p.y), { skipHistory: true });
          if (!res.ok || !res.pointId) throw new Error(res.message ?? "点创建失败");
          pointIds.push(res.pointId);
        }

        const segmentIds: string[] = [];
        for (let i = 0; i < pointIds.length; i++) {
          const a = pointIds[i];
          const b = pointIds[(i + 1) % pointIds.length];
          const segRes = this.addSegmentBetweenPoints(a, b, { skipHistory: true });
          if (!segRes.ok || !segRes.segmentId) throw new Error(segRes.message ?? "线段创建失败");
          segmentIds.push(segRes.segmentId);
        }

        const composite = createComposite({
          children: [...pointIds, ...segmentIds],
          ownsPoints: true,
          ownedPointIds: [...pointIds],
          templateKey,
          label: templateLabel(templateKey) ?? "组合图形",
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

    createCompositeFromTemplate(templateKey: CompositeTemplateKey, params?: Partial<CompositeTemplateParams>, options?: HistoryOptions): StorageResult {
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

        this.pushHistorySnapshot(options);

        const template = builder(params);

        const pointIds: string[] = [];
        for (const p of template.points) {
          const res = this.addPointFromInput(format(p.x), format(p.y), { skipHistory: true });
          if (!res.ok || !res.pointId) throw new Error(res.message ?? "点创建失败");
          pointIds.push(res.pointId);
        }

        const segmentIds: string[] = [];
        for (const [aIdx, bIdx] of template.edges ?? []) {
          const pa = pointIds[aIdx];
          const pb = pointIds[bIdx];
          if (!pa || !pb) continue;
          const segRes = this.addSegmentBetweenPoints(pa, pb, { skipHistory: true });
          if (!segRes.ok || !segRes.segmentId) throw new Error(segRes.message ?? "线段创建失败");
          segmentIds.push(segRes.segmentId);
        }

        const circleIds: string[] = [];
        for (const c of template.circles ?? []) {
          const centerId = pointIds[c.centerIdx];
          const radiusId = pointIds[c.radiusIdx];
          if (!centerId || !radiusId) continue;
          const res = this.addCircleFromPoints(centerId, radiusId, { skipRecompute: true, skipHistory: true });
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
            const rid = this.addManualRelation(rel.type as RelationType, entities, { skipHistory: true });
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
          label: template.label,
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
      options?: { ownedPointIds?: string[]; skipHistory?: boolean }
    ): StorageResult {
      if (!Array.isArray(pointIds) || pointIds.length < 3) {
        return { ok: false, message: "至少需要 3 个点" };
      }

      try {
        this.pushHistorySnapshot(options);

        const segmentIds: string[] = [];
        for (let i = 0; i < pointIds.length; i++) {
          const a = pointIds[i];
          const b = pointIds[(i + 1) % pointIds.length];
          const segRes = this.addSegmentBetweenPoints(a, b, { skipHistory: true });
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
        this.pushHistorySnapshot();

        const pA = this.addPointFromInput("-2", "0", { skipHistory: true });
        if (!pA.ok || !pA.pointId) throw new Error(pA.message ?? "示例点 A 创建失败");

        const pB = this.addPointFromInput("2", "0", { skipHistory: true });
        if (!pB.ok || !pB.pointId) throw new Error(pB.message ?? "示例点 B 创建失败");

        const pC = this.addPointFromInput("0", "1.5", { skipHistory: true });
        if (!pC.ok || !pC.pointId) throw new Error(pC.message ?? "示例点 C 创建失败");

        const sAB = this.addSegmentBetweenPoints(pA.pointId, pB.pointId, { skipHistory: true });
        if (!sAB.ok) throw new Error(sAB.message ?? "示例线段 AB 创建失败");

        const sAC = this.addSegmentBetweenPoints(pA.pointId, pC.pointId, { skipHistory: true });
        if (!sAC.ok) throw new Error(sAC.message ?? "示例线段 AC 创建失败");

        const sBC = this.addSegmentBetweenPoints(pB.pointId, pC.pointId, { skipHistory: true });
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

        const raw = await runReasoningWithFallback(req, {
          allowMockFallback: this.aiOptions.allowMockFallback,
          maxRetry: this.aiOptions.maxRetry,
        });
        const validated = validateReasoningResult(raw, undefined);
        if (!validated.ok) {
          throw new Error(validated.message);
        }
        this.aiResult = validated.data;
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
      this.pushHistorySnapshot();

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
