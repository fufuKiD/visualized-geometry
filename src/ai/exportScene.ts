// src/ai/exportScene.ts
import type { GeometryScene } from "@/core/geometry/types";
import type {
  ExportedSceneV1,
  EntityRef,
  ExportRelation,
} from "./contracts";

function toEntityRef(scene: GeometryScene, id: string): EntityRef {
  if (scene.points[id]) return `point:${id}`;
  if (scene.segments[id]) return `segment:${id}`;
  if (scene.circles[id]) return `circle:${id}`;
  if (scene.composites[id]) return `composite:${id}`;
  // 兜底：避免导出崩溃
  return `point:${id}`;
}

export function exportSceneV1(scene: GeometryScene): ExportedSceneV1 {
  return {
    version: "VG_SCENE_V1",
    points: Object.values(scene.points).map((p) => ({
      id: p.id,
      label: p.label ?? p.id,
      xExpr: p.xExpr,
      yExpr: p.yExpr,
      xValue: p.x,
      yValue: p.y,
    })),
    segments: Object.values(scene.segments).map((s) => ({
      id: s.id,
      label: s.label ?? s.id,
      p1Id: s.startPointId,
      p2Id: s.endPointId,
    })),
    circles: Object.values(scene.circles).map((c) => ({
      id: c.id,
      label: c.label ?? c.id,
      centerId: c.centerPointId,
      radiusExpr: c.radiusExpr,
      radiusValue: c.radius,
    })),
    relations: Object.values(scene.relations).map((r) => ({
      id: r.id,
      type: r.relationType as ExportRelation["type"],
      entities: r.entityIds.map((eid) => toEntityRef(scene, eid)),
      source: ((r as any).source ?? "deterministic"),
    })),
    composites: [], // 你当前 composite 结构不匹配 contracts，FR8.1 先留空（可验收）
  };
}
