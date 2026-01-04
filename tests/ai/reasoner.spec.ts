import { describe, it, expect, vi, beforeEach, afterEach, Mock } from "vitest";
import { runReasoningWithFallback } from "@/ai/reasoner";
import type { ReasoningRequestV1 } from "@/ai/contracts";
import { askAI, getApiBaseUrl } from "@/api/backend";

vi.mock("@/api/backend", () => {
  return {
    askAI: vi.fn(),
    getApiBaseUrl: vi.fn(() => "https://api.example.com"),
  };
});

const baseReq: ReasoningRequestV1 = {
  version: "VG_REASON_REQ_V1",
  scene: {
    version: "VG_SCENE_V1",
    points: [],
    segments: [],
    circles: [],
    relations: [],
    composites: [],
  },
  question: "demo",
};

describe("runReasoningWithFallback", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("uses API when configured and succeeds", async () => {
    const askAIMock = askAI as unknown as Mock;
    askAIMock.mockResolvedValue({
      ok: true,
      status: 200,
      data: { content: "ok", model: "test-model", truncated: false },
    });

    const result = await runReasoningWithFallback(baseReq);
    expect(result.steps).toEqual(["ok"]);
    expect(result.warnings ?? []).toContain("模型: test-model");
    expect(askAIMock).toHaveBeenCalledTimes(1);
    expect((getApiBaseUrl as unknown as Mock)).toHaveBeenCalled();
  });

  it("falls back to mock when API fails", async () => {
    const askAIMock = askAI as unknown as Mock;
    askAIMock.mockRejectedValue(new Error("network down"));

    const result = await runReasoningWithFallback(baseReq);
    expect(result.steps.length).toBeGreaterThan(0);
    expect((result.warnings ?? []).some((w) => w.includes("回退"))).toBe(true);
    expect(askAIMock).toHaveBeenCalled();
  });
});
