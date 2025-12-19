// src/storage/types.ts
import type { GeometryScene } from "@/core/geometry/types";
import type { Vec2 } from "@/canvas/types";

export const VG_SAVE_V1 = "VG_SAVE_V1" as const;
export type VGSaveVersion = typeof VG_SAVE_V1;

export type PersistedToolV1 = "point" | "segment" | "circle";

/**
 * ✅ 只存 center/zoom，不存 viewport（viewport 由当前 canvas 尺寸决定）
 */
export interface PersistedViewStateV1 {
  center: Vec2;
  zoom: number;
}

/**
 * ✅ 用于避免加载后 ID 冲突（你现在是 P_#, S_#, C_# 共用 nextIdCounter）
 */
export interface PersistedUIStateV1 {
  nextIdCounter: number;
  nextLabelIndex: number;
  currentTool: PersistedToolV1;
  selectedId: string | null;
}

/**
 * ✅ V1 保存内容：scene + (可选) view + (可选) ui
 * - scene 用你的 GeometryScene（Record 结构），加载最省事
 * - view/ui 做可选字段，方便以后扩展/迁移
 */
export interface SavedPayloadV1 {
  scene: GeometryScene;
  view?: PersistedViewStateV1;
  ui?: PersistedUIStateV1;
}

export interface SaveMetaV1 {
  id: string;
  name: string;
  createdAt: string; // ISO
  updatedAt: string; // ISO
}

export interface SavedRecordV1 extends SaveMetaV1 {
  version: VGSaveVersion;
  payload: SavedPayloadV1;
}

export type SaveIndexEntryV1 = SaveMetaV1;

export function nowIso(): string {
  return new Date().toISOString();
}

export function makeSaveId(prefix = "S"): string {
  const g = globalThis as any;
  if (g?.crypto?.randomUUID) return `${prefix}_${g.crypto.randomUUID()}`;

  const t = Date.now().toString(36);
  const r = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${t}_${r}`;
}
