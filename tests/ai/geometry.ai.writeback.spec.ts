import { describe, it, expect } from "vitest";
import { setActivePinia, createPinia } from "pinia";
import { useGeometryStore } from "@/stores/geometry";
import type { ExportRelation, EntityRef } from "@/ai/contracts";

describe("FR8 applyAIRelations + FR6 recompute should keep AI relations", () => {
  it("keeps AI relation after recomputeDeterministicRelations()", () => {
    setActivePinia(createPinia());
    const g = useGeometryStore();

    const p1 = g.addPointFromInput("0", "0");
    const p2 = g.addPointFromInput("3", "0");
    const p3 = g.addPointFromInput("0", "4");

    expect(p1.ok).toBe(true);
    expect(p1.pointId).toBeTruthy();
    expect(p2.ok).toBe(true);
    expect(p2.pointId).toBeTruthy();
    expect(p3.ok).toBe(true);
    expect(p3.pointId).toBeTruthy();

    const s1 = g.addSegmentBetweenPoints(p1.pointId!, p2.pointId!);
    const s2 = g.addSegmentBetweenPoints(p1.pointId!, p3.pointId!);

    expect(s1.ok).toBe(true);
    expect(s1.segmentId).toBeTruthy();
    expect(s2.ok).toBe(true);
    expect(s2.segmentId).toBeTruthy();

    const rel: ExportRelation = {
      id: "ai_rel_test",
      type: "equal_length",
      entities: [
        `segment:${s1.segmentId!}` as EntityRef,
        `segment:${s2.segmentId!}` as EntityRef,
      ],
      source: "ai",
    };

    g.applyAIRelations([rel]);

    const findAIEqual = () =>
      Object.values(g.scene.relations).find((r: any) => {
        const src = r.source ?? "deterministic";
        return (
          src === "ai" &&
          r.relationType === "equal_length" &&
          Array.isArray(r.entityIds) &&
          r.entityIds.includes(s1.segmentId!) &&
          r.entityIds.includes(s2.segmentId!)
        );
      });

    expect(findAIEqual()).toBeTruthy();

    // 触发 FR6 重算（以前这里会把 AI/手动关系刷掉）
    g.recomputeDeterministicRelations();

    expect(findAIEqual()).toBeTruthy();
  });
});
