// API client for backend auth/storage
export const MAX_SCENE_BYTES = 1_048_576;

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? "/api").replace(/\/$/, "");
const REQUEST_TIMEOUT_MS = 15_000;
const AUTH_STORAGE_KEY = "vg:auth:v1";

export function getApiBaseUrl(): string {
  return API_BASE_URL;
}

let accessToken: string | null = null;
let csrfToken: string | null = null;

type TokenSink = (tokens: { accessToken: string | null; csrfToken?: string | null }) => void;
let tokenSink: TokenSink | null = null;
type AuthFailureSink = () => void;
let authFailureSink: AuthFailureSink | null = null;

const MAX_429_RETRIES = 1;
const MAX_RETRY_AFTER_MS = 15_000;
const DEFAULT_RETRY_AFTER_MS = 1_000;

import type { ExportedSceneV1 } from "@/ai/contracts";
export type ApiError = { ok: false; status: number; code: string; message: string; retryAfterMs?: number | null };
export type ApiSuccess<T> = { ok: true; status: number; data: T; csrfToken?: string | null };
export type ApiResult<T> = ApiSuccess<T> | ApiError;

export interface LoginResponse {
  accessToken: string;
  expiresIn: number;
  user: { id: string; name: string; avatar?: string | null };
}

export interface RegisterRequest {
  username: string;
  password: string;
  name?: string;
}

export interface RefreshResponse {
  accessToken: string;
  expiresIn: number;
}

export interface MeResponse {
  id: string;
  name?: string;
  avatar?: string | null;
}

export interface SaveSummary {
  id: string;
  name: string;
  version: number;
  updatedAt: string;
  size: number;
}

export interface SaveListResponse {
  items: SaveSummary[];
  nextCursor?: string | null;
}

export interface SaveDetail extends SaveSummary {
  sceneJson: ExportedSceneV1;
}

export interface SaveUpsertBody {
  name: string;
  sceneJson: ExportedSceneV1;
  version: number;
  clientId: string;
  checksum?: string;
  expectedVersion?: number;
}

export interface AiAskRequest {
  prompt: string;
  context?: string | null;
  mode?: string | null;
}

export interface AiAskResponse {
  content: string;
  model?: string | null;
  truncated?: boolean | null;
}

function persistAuthTokens(tokens: { accessToken: string | null; csrfToken: string | null }) {
  try {
    localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(tokens));
  } catch {
    // ignore storage errors (e.g., private mode)
  }
}

function clearPersistedAuthTokens() {
  try {
    localStorage.removeItem(AUTH_STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

export function loadStoredAuthTokens(): { accessToken: string | null; csrfToken: string | null } | null {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { accessToken?: string | null; csrfToken?: string | null };
    return {
      accessToken: parsed?.accessToken ?? null,
      csrfToken: parsed?.csrfToken ?? null,
    };
  } catch {
    return null;
  }
}

export function setAccessToken(token: string | null) {
  accessToken = token ?? null;
  persistAuthTokens({ accessToken, csrfToken });
  if (tokenSink) tokenSink({ accessToken, csrfToken });
}

export function setCsrfToken(token: string | null) {
  csrfToken = token ?? null;
  persistAuthTokens({ accessToken, csrfToken });
  if (tokenSink) tokenSink({ accessToken, csrfToken });
}

export function setAuthTokens(tokens: { accessToken: string | null; csrfToken?: string | null }) {
  accessToken = tokens.accessToken ?? null;
  csrfToken = tokens.csrfToken ?? null;
  persistAuthTokens({ accessToken, csrfToken });
  if (tokenSink) tokenSink({ accessToken, csrfToken });
}

export function setAuthTokenSink(fn: TokenSink | null) {
  tokenSink = fn;
}

export function setAuthFailureSink(fn: AuthFailureSink | null) {
  authFailureSink = fn;
}

export function clearAuthTokens() {
  accessToken = null;
  csrfToken = null;
  clearPersistedAuthTokens();
  if (tokenSink) tokenSink({ accessToken, csrfToken });
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseRetryAfter(header: string | null): number | null {
  if (!header) return null;
  const numeric = Number(header);
  if (!Number.isNaN(numeric) && numeric >= 0) {
    return Math.min(numeric * 1000, MAX_RETRY_AFTER_MS);
  }
  const dateTs = Date.parse(header);
  if (!Number.isNaN(dateTs)) {
    return Math.min(Math.max(dateTs - Date.now(), 0), MAX_RETRY_AFTER_MS);
  }
  return null;
}

function applyCsrfFromHeader(header: string | null) {
  if (header) setCsrfToken(header);
}

function notifyAuthFailure() {
  if (authFailureSink) authFailureSink();
}

type RequestOptions = {
  method?: string;
  body?: unknown;
  auth?: boolean;
  csrf?: boolean;
  idempotencyKey?: string;
  signal?: AbortSignal;
  skipAuthRefresh?: boolean;
  retry429?: boolean;
  retry429Limit?: number;
};

function buildUrl(path: string): string {
  if (path.startsWith("http://") || path.startsWith("https://")) return path;
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${API_BASE_URL}${normalized}`;
}

function normalizeError(status: number, payload: any, retryAfterMs?: number | null): ApiError {
  const code = payload?.code || `HTTP_${status}`;
  const message = payload?.message || "请求失败，请稍后再试";
  return { ok: false, status, code, message, retryAfterMs };
}

function toJsonBody(body: unknown): string | undefined {
  return body === undefined ? undefined : JSON.stringify(body);
}

export function makeIdempotencyKey(): string {
  const g = globalThis as any;
  if (g?.crypto?.randomUUID) return g.crypto.randomUUID();
  const t = Date.now().toString(36);
  const r = Math.random().toString(36).slice(2, 10);
  return `idem_${t}_${r}`;
}

export function measureUtf8Bytes(input: string): number {
  return new TextEncoder().encode(input).length;
}

async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<ApiResult<T>> {
  const max429Retries = options.retry429Limit ?? MAX_429_RETRIES;

  const attempt = async (opts: RequestOptions, allowRefresh: boolean, retryCount: number): Promise<ApiResult<T>> => {
    const headers: Record<string, string> = {
      Accept: "application/json",
    };

    if (opts.body !== undefined) headers["Content-Type"] = "application/json";
    if (opts.auth && accessToken) headers.Authorization = `Bearer ${accessToken}`;
    if (opts.csrf && csrfToken) headers["X-CSRF-Token"] = csrfToken;
    if (opts.idempotencyKey) headers["Idempotency-Key"] = opts.idempotencyKey;

    const controller = new AbortController();
    const abortTimer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    if (opts.signal) {
      if (opts.signal.aborted) controller.abort();
      else opts.signal.addEventListener("abort", () => controller.abort(), { once: true });
    }

    let res: Response;
    try {
      res = await fetch(buildUrl(path), {
        method: opts.method ?? "GET",
        headers,
        credentials: "include",
        body: toJsonBody(opts.body),
        signal: controller.signal,
      });
    } catch (err: any) {
      clearTimeout(abortTimer);
      const isAbort = err?.name === "AbortError";
      const message = opts.signal?.aborted
        ? "请求已取消"
        : isAbort
          ? "请求超时，请检查后端服务是否可用"
          : err instanceof Error
            ? err.message
            : "网络请求失败，请稍后再试";
      return { ok: false, status: 0, code: isAbort ? "REQUEST_TIMEOUT" : "NETWORK_ERROR", message } as ApiError;
    } finally {
      clearTimeout(abortTimer);
    }

    const csrfFromHeader = res.headers.get("X-CSRF-Token");
    let parsed: any = null;
    try {
      parsed = await res.json();
    } catch {
      parsed = null;
    }

    if (res.status === 429 && opts.retry429 !== false && retryCount < max429Retries) {
      const retryAfterMs = parseRetryAfter(res.headers.get("Retry-After")) ?? DEFAULT_RETRY_AFTER_MS;
      await sleep(retryAfterMs);
      return attempt(opts, allowRefresh, retryCount + 1);
    }

    const isAuthError = res.status === 401 || parsed?.code === "AUTH_EXPIRED" || parsed?.code === "AUTH_INVALID";

    if (!res.ok || parsed?.ok === false) {
      if (isAuthError && opts.auth && allowRefresh && !opts.skipAuthRefresh) {
        const refreshed = await refreshAccessToken();
        if (refreshed) {
          return attempt({ ...opts, skipAuthRefresh: true }, false, retryCount);
        }
      }
      if (isAuthError && opts.auth) {
        notifyAuthFailure();
      }
      const retryAfterMs = res.status === 429 ? parseRetryAfter(res.headers.get("Retry-After")) : null;
      return normalizeError(res.status, parsed, retryAfterMs);
    }

    applyCsrfFromHeader(csrfFromHeader);

    if (parsed?.ok === true && parsed.data !== undefined) {
      return { ok: true, status: res.status, data: parsed.data as T, csrfToken: csrfFromHeader };
    }

    return { ok: true, status: res.status, data: parsed as T, csrfToken: csrfFromHeader };
  };

  return attempt(options, true, 0);
}

let refreshPromise: Promise<boolean> | null = null;

async function refreshAccessToken(): Promise<boolean> {
  if (refreshPromise) return refreshPromise;

  refreshPromise = (async () => {
    const res = await apiRequest<RefreshResponse>("/auth/refresh", { method: "POST", csrf: true, skipAuthRefresh: true });
    if (!res.ok) {
      clearAuthTokens();
      return false;
    }
    setAuthTokens({ accessToken: res.data.accessToken, csrfToken: res.csrfToken ?? csrfToken });
    return true;
  })().finally(() => {
    refreshPromise = null;
  });

  return refreshPromise;
}

export function askAI(body: AiAskRequest): Promise<ApiResult<AiAskResponse>> {
  return apiRequest<AiAskResponse>("/ai/ask", { method: "POST", auth: true, body });
}

export async function loginApi(payload: { username: string; password: string }): Promise<ApiResult<LoginResponse>> {
  return apiRequest<LoginResponse>("/auth/login", { method: "POST", body: payload });
}

export async function registerApi(payload: RegisterRequest): Promise<ApiResult<LoginResponse>> {
  return apiRequest<LoginResponse>("/auth/register", { method: "POST", body: payload });
}

export async function refreshApi(): Promise<ApiResult<RefreshResponse>> {
  return apiRequest<RefreshResponse>("/auth/refresh", { method: "POST", csrf: true, skipAuthRefresh: true });
}

export async function meApi(): Promise<ApiResult<MeResponse>> {
  return apiRequest<MeResponse>("/auth/me", { auth: true });
}

export async function logoutApi(): Promise<ApiResult<{ ok: true }>> {
  return apiRequest<{ ok: true }>("/auth/logout", { method: "POST" });
}

export async function listSavesApi(params?: {
  cursor?: string;
  pageSize?: number;
}): Promise<ApiResult<SaveListResponse>> {
  const qs = new URLSearchParams();
  if (params?.cursor) qs.set("cursor", params.cursor);
  if (params?.pageSize) qs.set("pageSize", String(params.pageSize));
  const suffix = qs.toString();
  const path = suffix ? `/storage/saves?${suffix}` : "/storage/saves";
  return apiRequest<SaveListResponse>(path, { auth: true });
}

export async function getSaveApi(id: string): Promise<ApiResult<SaveDetail>> {
  return apiRequest<SaveDetail>(`/storage/saves/${encodeURIComponent(id)}`, { auth: true });
}

export async function createSaveApi(
  body: SaveUpsertBody,
  idempotencyKey = makeIdempotencyKey()
): Promise<ApiResult<{ id: string; updatedAt: string }>> {
  return apiRequest(`/storage/saves`, { method: "POST", body, auth: true, idempotencyKey });
}

export async function updateSaveApi(
  id: string,
  body: SaveUpsertBody,
  idempotencyKey = makeIdempotencyKey()
): Promise<ApiResult<{ id: string; updatedAt: string }>> {
  return apiRequest(`/storage/saves/${encodeURIComponent(id)}`, {
    method: "PUT",
    body,
    auth: true,
    idempotencyKey,
  });
}

export async function deleteSaveApi(
  id: string,
  idempotencyKey = makeIdempotencyKey()
): Promise<ApiResult<{ ok: true }>> {
  return apiRequest(`/storage/saves/${encodeURIComponent(id)}`, {
    method: "DELETE",
    auth: true,
    idempotencyKey,
  });
}
