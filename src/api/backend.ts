// API client for backend auth/storage
export const MAX_SCENE_BYTES = 1_048_576;

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? "/api").replace(/\/$/, "");

let accessToken: string | null = null;
let csrfToken: string | null = null;

import type { ExportedSceneV1 } from "@/ai/contracts";
export type ApiError = { ok: false; status: number; code: string; message: string };
export type ApiSuccess<T> = { ok: true; status: number; data: T; csrfToken?: string | null };
export type ApiResult<T> = ApiSuccess<T> | ApiError;

export interface LoginResponse {
  accessToken: string;
  expiresIn: number;
  user: { id: string; name: string; avatar?: string | null };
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

export function setAccessToken(token: string | null) {
  accessToken = token ?? null;
}

export function setCsrfToken(token: string | null) {
  csrfToken = token ?? null;
}

export function setAuthTokens(tokens: { accessToken: string | null; csrfToken?: string | null }) {
  setAccessToken(tokens.accessToken);
  setCsrfToken(tokens.csrfToken ?? null);
}

export function clearAuthTokens() {
  accessToken = null;
  csrfToken = null;
}

type RequestOptions = {
  method?: string;
  body?: unknown;
  auth?: boolean;
  csrf?: boolean;
  idempotencyKey?: string;
  signal?: AbortSignal;
};

function buildUrl(path: string): string {
  if (path.startsWith("http://") || path.startsWith("https://")) return path;
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${API_BASE_URL}${normalized}`;
}

function normalizeError(status: number, payload: any): ApiError {
  const code = payload?.code || `HTTP_${status}`;
  const message = payload?.message || "请求失败，请稍后再试";
  return { ok: false, status, code, message };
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
  const headers: Record<string, string> = {
    Accept: "application/json",
  };

  if (options.body !== undefined) headers["Content-Type"] = "application/json";
  if (options.auth && accessToken) headers.Authorization = `Bearer ${accessToken}`;
  if (options.csrf && csrfToken) headers["X-CSRF-Token"] = csrfToken;
  if (options.idempotencyKey) headers["Idempotency-Key"] = options.idempotencyKey;

  const res = await fetch(buildUrl(path), {
    method: options.method ?? "GET",
    headers,
    credentials: "include",
    body: toJsonBody(options.body),
    signal: options.signal,
  });

  const csrfFromHeader = res.headers.get("X-CSRF-Token");
  let parsed: any = null;
  try {
    parsed = await res.json();
  } catch {
    parsed = null;
  }

  if (!res.ok) return normalizeError(res.status, parsed);
  if (parsed?.ok === false) return normalizeError(res.status, parsed);

  if (parsed?.ok === true && parsed.data !== undefined) {
    return { ok: true, status: res.status, data: parsed.data as T, csrfToken: csrfFromHeader };
  }

  return { ok: true, status: res.status, data: parsed as T, csrfToken: csrfFromHeader };
}

export async function loginApi(payload: { username: string; password: string }): Promise<ApiResult<LoginResponse>> {
  return apiRequest<LoginResponse>("/auth/login", { method: "POST", body: payload });
}

export async function refreshApi(): Promise<ApiResult<RefreshResponse>> {
  return apiRequest<RefreshResponse>("/auth/refresh", { method: "POST", csrf: true });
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
