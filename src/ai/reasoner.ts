// src/ai/reasoner.ts
import type { ReasoningRequestV1, ReasoningResultV1, EntityRef, ExportRelation } from "./contracts";
import { askAI, getApiBaseUrl } from "@/api/backend";

const DEFAULT_TIMEOUT_MS = 8000;
const DEFAULT_MAX_RETRY = 1;

export type ApiConfig = {
  maxRetry?: number;
  allowMockFallback?: boolean;
};

export type ReasonerRuntimeInfo = {
  endpoint: string | null;
  allowMockFallback: boolean;
  mode: "api-only" | "api-with-fallback" | "mock-only";
  timeoutMs: number;
  maxRetry: number;
};

export class ReasonerApiError extends Error {
  status?: number;
  statusText?: string;
  bodySnippet?: string;
  endpoint?: string;
}

export function getReasonerRuntimeInfo(opts?: Partial<ApiConfig>): ReasonerRuntimeInfo {
  const allowMockFallback = opts?.allowMockFallback ?? true;
  const maxRetry = opts?.maxRetry ?? DEFAULT_MAX_RETRY;
  return {
    endpoint: `${getApiBaseUrl()}/ai/ask`,
    allowMockFallback,
    mode: allowMockFallback ? "api-with-fallback" : "api-only",
    timeoutMs: DEFAULT_TIMEOUT_MS,
    maxRetry,
  };
}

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

function toReasoningResultFromAi(content: string, truncated?: boolean | null, model?: string | null): ReasoningResultV1 {
  const steps = content
    .split(/\r?\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
  return {
    version: "VG_REASON_RES_V1",
    steps: steps.length > 0 ? steps : [content],
    newRelations: [],
    properties: [],
    warnings: [
      ...(truncated ? ["提示已截断，后端按上限截断输入"] : []),
      ...(model ? [`模型: ${model}`] : []),
    ].filter(Boolean),
  };
}

async function runReasoningViaBackend(
  req: ReasoningRequestV1,
  config?: Partial<ApiConfig>
): Promise<ReasoningResultV1> {
  const maxRetry = config?.maxRetry ?? DEFAULT_MAX_RETRY;
  const endpoint = `${getApiBaseUrl()}/ai/ask`;
  let lastError: any = null;

  for (let attempt = 1; attempt <= maxRetry; attempt++) {
    try {
      const res = await askAI({
        prompt: req.question ?? "请基于场景进行几何推理并给出步骤",
        context: JSON.stringify(req.scene),
        mode: "reason",
      });
      if (!res.ok) {
        const err = new ReasonerApiError(res.message || "推理接口返回错误");
        err.status = res.status;
        err.endpoint = endpoint;
        throw err;
      }
      return toReasoningResultFromAi(res.data.content, res.data.truncated, res.data.model ?? undefined);
    } catch (err: any) {
      lastError = err;
      if (attempt >= maxRetry) break;
    }
  }

  throw lastError ?? new Error("推理接口调用失败");
}

/**
 * 统一的推理入口：优先后端 API（带鉴权），失败时回退到 mock，并添加警告。
 */
export async function runReasoningWithFallback(
  req: ReasoningRequestV1,
  opts?: Partial<ApiConfig>
): Promise<ReasoningResultV1> {
  const allowMockFallback = opts?.allowMockFallback ?? true;
  const maxRetry = opts?.maxRetry ?? DEFAULT_MAX_RETRY;

  try {
    return await runReasoningViaBackend(req, { maxRetry });
  } catch (err: any) {
    if (!allowMockFallback) throw err;

    const mock = await runReasoningMock(req);
    const warning = err?.message ?? String(err ?? "未知错误");
    return {
      ...mock,
      warnings: [
        ...(mock.warnings ?? []),
        `推理接口不可用，已回退到本地 mock：${warning}`,
      ],
    };
  }
}
