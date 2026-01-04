// src/ai/reasoner.ts
import type {
  ReasoningRequestV1,
  ReasoningResultV1,
  EntityRef,
  ExportRelation,
} from "./contracts";
import { parseReasoningResultV1 } from "./contracts";

const DEFAULT_TIMEOUT_MS = 8000;
const DEFAULT_API_PATH = "/api/reason";
const DEFAULT_MAX_RETRY = 1;

export type ApiConfig = {
  endpoint?: string;
  timeoutMs: number;
  maxRetry: number;
  allowMockFallback: boolean;
};

export type ReasonerRuntimeInfo = {
  endpoint?: string;
  allowMockFallback: boolean;
  mode: "api-only" | "api-with-fallback" | "mock-only";
  timeoutMs: number;
  maxRetry: number;
};

function parseBool(raw: any, fallback: boolean): boolean {
  if (typeof raw === "boolean") return raw;
  if (typeof raw === "string") {
    const lowered = raw.toLowerCase();
    if (["true", "1", "yes", "on"].includes(lowered)) return true;
    if (["false", "0", "no", "off"].includes(lowered)) return false;
  }
  return fallback;
}

function resolveEndpoint(env: Record<string, any>): string | undefined {
  const explicit = env.VITE_REASON_API_URL as string | undefined;
  if (explicit && explicit.trim().length > 0) return explicit.trim();

  const base = env.VITE_REASON_API_BASE_URL as string | undefined;
  if (!base || base.trim().length === 0) return undefined;

  const path = (env.VITE_REASON_API_PATH as string | undefined) || DEFAULT_API_PATH;
  try {
    // URL() 会自动处理双斜杠问题
    return new URL(path, base).toString();
  } catch {
    return undefined;
  }
}

export class ReasonerApiError extends Error {
  status?: number;
  statusText?: string;
  bodySnippet?: string;
  endpoint?: string;
}

export function getApiConfig(): ApiConfig {
  // 优先 import.meta.env，其次仅在存在时回退 process.env（避免浏览器无 process 时报错）
  const env = (
    (typeof import.meta !== "undefined" ? (import.meta as any)?.env : undefined) ??
    (typeof process !== "undefined" ? (process as any).env : undefined) ??
    {}
  ) as Record<string, any>;

  const timeoutRaw = env.VITE_REASON_API_TIMEOUT_MS as string | number | undefined;
  const timeout = Number(timeoutRaw);
  const maxRetryRaw = env.VITE_REASON_API_MAX_RETRY as string | number | undefined;
  const parsedRetry = Number(maxRetryRaw);

  return {
    endpoint: resolveEndpoint(env),
    timeoutMs: Number.isFinite(timeout) ? timeout : DEFAULT_TIMEOUT_MS,
    maxRetry: Number.isFinite(parsedRetry) && parsedRetry > 0 ? parsedRetry : DEFAULT_MAX_RETRY,
    allowMockFallback: parseBool(env.VITE_REASON_ALLOW_MOCK_FALLBACK, true),
  };
}

export function getReasonerRuntimeInfo(): ReasonerRuntimeInfo {
  const cfg = getApiConfig();
  const mode: ReasonerRuntimeInfo["mode"] = cfg.endpoint
    ? cfg.allowMockFallback
      ? "api-with-fallback"
      : "api-only"
    : "mock-only";

  return {
    endpoint: cfg.endpoint,
    allowMockFallback: cfg.allowMockFallback,
    mode,
    timeoutMs: cfg.timeoutMs,
    maxRetry: cfg.maxRetry,
  };
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs: number) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, { ...init, signal: controller.signal });
    return resp;
  } finally {
    clearTimeout(timer);
  }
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

// 真实 API：符合 NFR8（前端不存 key）
// 你需要自己实现后端 /api/reason
export async function runReasoningViaApi(
  req: ReasoningRequestV1,
  config?: Partial<ApiConfig>
): Promise<ReasoningResultV1> {
  const merged = { ...getApiConfig(), ...config } satisfies ApiConfig;
  const { endpoint, timeoutMs, maxRetry } = merged;
  if (!endpoint) {
    throw new Error("未配置 VITE_REASON_API_URL 或 VITE_REASON_API_BASE_URL，无法调用推理接口");
  }

  let lastError: any;
  for (let attempt = 1; attempt <= maxRetry; attempt++) {
    try {
      const resp = await fetchWithTimeout(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(req),
      }, timeoutMs);

      if (!resp.ok) {
        let bodySnippet = "";
        try {
          bodySnippet = (await resp.text()).slice(0, 200);
        } catch {
          // ignore body read errors
        }
        const err = new ReasonerApiError(
          `推理接口返回异常: ${resp.status} ${resp.statusText}${bodySnippet ? ` | body: ${bodySnippet}` : ""}`
        );
        err.status = resp.status;
        err.statusText = resp.statusText;
        err.bodySnippet = bodySnippet;
        err.endpoint = endpoint;
        throw err;
      }

      const json = await resp.json();
      return parseReasoningResultV1(json);
    } catch (err: any) {
      lastError = err;
      if (attempt >= maxRetry) break;
    }
  }

  throw lastError ?? new Error("推理接口调用失败");
}

/**
 * 统一的推理入口：优先真实 API，失败时回退到 mock，并添加警告。
 */
export async function runReasoningWithFallback(
  req: ReasoningRequestV1,
  opts?: Partial<ApiConfig>
): Promise<ReasoningResultV1> {
  const merged = { ...getApiConfig(), ...opts } satisfies ApiConfig;
  const { endpoint, allowMockFallback } = merged;

  if (!endpoint) {
    if (!allowMockFallback) {
      throw new Error("未配置推理接口地址，且已禁用 mock 回退");
    }
    return runReasoningMock(req);
  }

  try {
    return await runReasoningViaApi(req, merged);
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
