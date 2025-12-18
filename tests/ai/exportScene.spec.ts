import { describe, it, expect } from "vitest";
import { exportSceneV1 } from "@/ai/exportScene";

describe("exportSceneV1", () => {
  it("exports empty scene", () => {
    const scene: any = {
      points: {},
      segments: {},
      circles: {},
      relations: {},
      composites: {},
    };

    const result = exportSceneV1(scene);

    expect(result.version).toBe("VG_SCENE_V1");
    expect(result.points).toEqual([]);
    expect(result.segments).toEqual([]);
    expect(result.circles).toEqual([]);
    expect(result.relations).toEqual([]);
    expect(result.composites).toEqual([]);
  });

  it("exports points/segments/relations with entity refs", () => {
    const scene: any = {
      points: {
        P_0: { id: "P_0", type: "point", label: "A", xExpr: "0", yExpr: "0", x: 0, y: 0 },
        P_1: { id: "P_1", type: "point", label: "B", xExpr: "1", yExpr: "0", x: 1, y: 0 },
      },
      segments: {
        S_0: { id: "S_0", type: "segment", label: "AB", startPointId: "P_0", endPointId: "P_1" },
      },
      circles: {},
      relations: {
        R_0: {
          id: "R_0",
          type: "relation",
          relationType: "equal_length",
          entityIds: ["S_0"],
          source: "ai",
        },
      },
      composites: {},
    };

    const result = exportSceneV1(scene);

    expect(result.points.length).toBe(2);
    expect(result.segments.length).toBe(1);
    expect(result.relations.length).toBe(1);

    expect(result.segments[0]).toMatchObject({
      id: "S_0",
      p1Id: "P_0",
      p2Id: "P_1",
    });

    expect(result.relations[0].source).toBe("ai");
    expect(result.relations[0].entities).toEqual(["segment:S_0"]);
  });
});
