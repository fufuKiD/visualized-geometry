import type { ReasoningResultV1, EntityRef, ExportRelation } from "@/ai/contracts";
import { parseReasoningResultV1 } from "@/ai/contracts";

export type ValidatedReasoning = {
  ok: true;
  data: ReasoningResultV1;
  warnings: string[];
} | {
  ok: false;
  message: string;
};

function entityExists(ref: EntityRef, scene: ReasoningResultV1["scene"] | undefined): boolean {
  if (!scene) return true; // 如果未传 scene，就不做存在性校验
  const [kind, id] = ref.split(":");
  switch (kind) {
    case "point":
      return Boolean((scene as any).points?.[id]);
    case "segment":
      return Boolean((scene as any).segments?.[id]);
    case "circle":
      return Boolean((scene as any).circles?.[id]);
    default:
      return false;
  }
}

function cleanRelations(rels: ExportRelation[], scene: ReasoningResultV1["scene"] | undefined) {
  const kept: ExportRelation[] = [];
  const warnings: string[] = [];

  for (const r of rels) {
    if (!r?.id || !r?.type || !Array.isArray(r.entities)) {
      warnings.push("丢弃无效关系：字段缺失");
      continue;
    }
    const entities = r.entities.filter((e) => typeof e === "string" && entityExists(e, scene));
    if (entities.length < 2) {
      warnings.push(`丢弃关系 ${r.id}：实体不足或不存在`);
      continue;
    }
    kept.push({ ...r, entities });
  }

  return { kept, warnings };
}

export function validateReasoningResult(raw: any, sceneForCheck?: ReasoningResultV1["scene"]): ValidatedReasoning {
  try {
    const parsed = parseReasoningResultV1(raw);
    const { kept, warnings } = cleanRelations(parsed.newRelations ?? [], sceneForCheck);
    return {
      ok: true,
      data: { ...parsed, newRelations: kept, warnings: [...(parsed.warnings ?? []), ...warnings] },
      warnings,
    };
  } catch (e: any) {
    return { ok: false, message: e?.message ?? "返回结果格式不符合预期" };
  }
}
