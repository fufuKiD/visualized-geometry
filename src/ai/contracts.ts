// src/ai/contracts.ts

export type RelationType =
  | "parallel"
  | "perpendicular"
  | "equal_length"
  | "collinear"
  | "concurrent";

export type EntityRef =
  | `point:${string}`
  | `segment:${string}`
  | `circle:${string}`
  | `composite:${string}`;

export interface ExportPoint {
  id: string;
  label: string;
  xExpr?: string;
  yExpr?: string;
  xValue: number;
  yValue: number;
}

export interface ExportSegment {
  id: string;
  p1Id: string;
  p2Id: string;
  label?: string;
}

export interface ExportCircle {
  id: string;
  centerId: string;
  radiusExpr?: string;
  radiusValue: number;
  label?: string;
}

export interface ExportRelation {
  id: string;
  type: RelationType;
  entities: EntityRef[];
  source?: "deterministic" | "manual" | "ai";
}

export interface ExportComposite {
  id: string;
  type: string;
  points: string[];
  segments: string[];
  relations?: string[];
}

export interface ExportedSceneV1 {
  version: "VG_SCENE_V1";
  points: ExportPoint[];
  segments: ExportSegment[];
  circles: ExportCircle[];
  relations: ExportRelation[];
  composites: ExportComposite[];
}

export interface ReasoningRequestV1 {
  version: "VG_REASON_REQ_V1";
  scene: ExportedSceneV1;
  question?: string;
}

export interface ReasoningResultV1 {
  version: "VG_REASON_RES_V1";
  steps: string[];
  newRelations: ExportRelation[];
  properties?: Array<{ key: string; expr: string; dependsOn?: EntityRef[] }>;
  warnings?: string[];
}

// -----------------------------
// runtime validation (minimal)
// -----------------------------
const isObj = (v: unknown): v is Record<string, any> =>
  typeof v === "object" && v !== null;

const isStrArr = (v: unknown): v is string[] =>
  Array.isArray(v) && v.every((x) => typeof x === "string");

export function parseReasoningResultV1(input: unknown): ReasoningResultV1 {
  if (!isObj(input) || input.version !== "VG_REASON_RES_V1") {
    throw new Error("AI 返回格式错误：version 缺失或不匹配");
  }
  if (!isStrArr(input.steps)) {
    throw new Error("AI 返回格式错误：steps 必须是 string[]");
  }
  if (!Array.isArray(input.newRelations)) {
    throw new Error("AI 返回格式错误：newRelations 必须是数组");
  }
  return input as ReasoningResultV1;
}
