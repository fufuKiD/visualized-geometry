import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { runReasoningWithFallback } from "@/ai/reasoner";
import type { ReasoningRequestV1 } from "@/ai/contracts";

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

function setEnv(url?: string, timeout?: string) {
  (import.meta as any).env = {
    ...(import.meta as any).env,
    VITE_REASON_API_URL: url,
    VITE_REASON_API_TIMEOUT_MS: timeout,
  };

  // 让非 Vite 环境（或代码回退到 process.env）也能读到
  if (url !== undefined) {
    process.env.VITE_REASON_API_URL = url;
  }
  if (timeout !== undefined) {
    process.env.VITE_REASON_API_TIMEOUT_MS = timeout;
  }
}

describe("runReasoningWithFallback", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("uses API when configured and succeeds", async () => {
    setEnv("https://api.example.com/reason", "5000");

    const mockResp = {
      version: "VG_REASON_RES_V1",
      steps: ["ok"],
      newRelations: [],
    };

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      statusText: "OK",
      json: () => Promise.resolve(mockResp),
    });
    vi.stubGlobal("fetch", fetchMock as any);

    const result = await runReasoningWithFallback(baseReq);
    expect(result.steps).toEqual(["ok"]);
    expect(result.warnings ?? []).toHaveLength(0);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("falls back to mock when API fails", async () => {
    setEnv("https://api.example.com/reason", "10");

    const fetchMock = vi.fn().mockRejectedValue(new Error("network down"));
    vi.stubGlobal("fetch", fetchMock as any);

    const result = await runReasoningWithFallback(baseReq);
    expect(result.steps.length).toBeGreaterThan(0);
    expect((result.warnings ?? []).some((w) => w.includes("回退"))).toBe(true);
  });
});
