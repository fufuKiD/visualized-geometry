import { describe, it, expect } from "vitest";
import { parseReasoningResultV1 } from "@/ai/contracts";

describe("parseReasoningResultV1", () => {
  it("throws on wrong version", () => {
    expect(() => parseReasoningResultV1({ version: "BAD", steps: [], newRelations: [] })).toThrow();
  });

  it("throws when steps is not string[]", () => {
    expect(() =>
      parseReasoningResultV1({
        version: "VG_REASON_RES_V1",
        steps: [{ text: "nope" }],
        newRelations: [],
      })
    ).toThrow();
  });

  it("accepts valid payload", () => {
    const ok = parseReasoningResultV1({
      version: "VG_REASON_RES_V1",
      steps: ["a", "b"],
      newRelations: [],
      warnings: ["w"],
    });

    expect(ok.version).toBe("VG_REASON_RES_V1");
    expect(ok.steps).toEqual(["a", "b"]);
    expect(ok.newRelations).toEqual([]);
  });
});
