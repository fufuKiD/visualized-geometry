// src/ai/reasoner.ts
import type {
  ReasoningRequestV1,
  ReasoningResultV1,
  EntityRef,
  ExportRelation,
} from "./contracts";
import { parseReasoningResultV1 } from "./contracts";

// mock：先把 FR8 主链路跑通（UI/store接入前也能用）
export async function runReasoningMock(req: ReasoningRequestV1): Promise<ReasoningResultV1> {
  const scene = req.scene;

  const s1 = scene.segments[0];
  const s2 = scene.segments[1];

  const newRelations: ExportRelation[] = [];
  if (s1 && s2) {
    newRelations.push({
      id: `ai_rel_${Date.now()}`,
      type: "equal_length",
      entities: [`segment:${s1.id}` as EntityRef, `segment:${s2.id}` as EntityRef],
      source: "ai",
    });
  }

  return {
    version: "VG_REASON_RES_V1",
    steps: [
      req.question ? `Question: ${req.question}` : "No question provided.",
      "Mock reasoning result (NOT guaranteed).",
      s1 && s2 ? `Suggest: equal_length(${s1.label ?? s1.id}, ${s2.label ?? s2.id})` : "Not enough segments to suggest relations.",
    ],
    properties: s1 ? [{ key: `len(${s1.label ?? s1.id})`, expr: "unknown (mock)" }] : [],
    newRelations,
    warnings: ["This is a mock. Replace with API for real reasoning."],
  };
}

// 真实 API：符合 NFR8（前端不存 key）
// 你需要自己实现后端 /api/reason
export async function runReasoningViaApi(req: ReasoningRequestV1): Promise<ReasoningResultV1> {
  const resp = await fetch("/api/reason", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(req),
  });

  const json = await resp.json();
  return parseReasoningResultV1(json);
}
