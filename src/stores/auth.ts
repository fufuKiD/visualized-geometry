import { defineStore } from "pinia";
import {
  clearAuthTokens,
  loginApi,
  logoutApi,
  meApi,
  refreshApi,
  registerApi,
  setAuthTokens,
  setAuthTokenSink,
  setAuthFailureSink,
  loadStoredAuthTokens,
} from "@/api/backend";

interface AuthState {
  loggedIn: boolean;
  userName: string | null;
  token: string | null;
  csrfToken: string | null;
  userId: string | null;
  lastError: string | null;
  loading: boolean;
}

export type AuthResult = { ok: true } | { ok: false; message: string; code?: string; retryAfterMs?: number | null };

function normalizeName(name?: string | null): string {
  const trimmed = name?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : "访客";
}

export const useAuthStore = defineStore("auth", {
  state: (): AuthState => ({
    loggedIn: false,
    userName: null,
    token: null,
    csrfToken: null,
    userId: null,
    lastError: null,
    loading: false,
  }),
  actions: {
    setSession(accessToken: string, csrf?: string | null) {
      this.token = accessToken;
      this.csrfToken = csrf ?? null;
      this.loggedIn = true;
      this.lastError = null;
      setAuthTokens({ accessToken, csrfToken: csrf ?? null });
    },
    clearSession(keepError = false) {
      this.loggedIn = false;
      this.userName = null;
      this.token = null;
      this.csrfToken = null;
      this.userId = null;
      if (!keepError) this.lastError = null;
      clearAuthTokens();
    },
    async login(credentials?: { username?: string; password?: string }): Promise<AuthResult> {
      this.loading = true;
      try {
        const username = credentials?.username?.trim() ?? "";
        const password = credentials?.password ?? "";

        if (!username || !password) {
          const message = "请输入用户名和密码";
          this.lastError = message;
          this.clearSession(true);
          return { ok: false, message, code: "AUTH_INVALID" };
        }
        const res = await loginApi({ username, password });

        if (!res.ok) {
          this.lastError = res.message;
          this.clearSession(true);
          return { ok: false, message: res.message, code: res.code, retryAfterMs: res.retryAfterMs };
        }

        if (!res.data || !res.data.accessToken) {
          const message = "登录响应缺少凭证，可能是后端未启动或 API 代理未生效";
          this.lastError = message;
          this.clearSession(true);
          return { ok: false, message };
        }

        this.userName = normalizeName(res.data.user?.name || res.data.user?.id || username);
        this.userId = res.data.user?.id ?? null;
        this.setSession(res.data.accessToken, res.csrfToken ?? this.csrfToken);
        return { ok: true };
      } catch (err) {
        const message = err instanceof Error ? err.message : "登录请求失败，请检查网络或后端服务";
        this.clearSession(true);
        this.lastError = message;
        return { ok: false, message };
      } finally {
        this.loading = false;
      }
    },
    async register(credentials: { username: string; password: string; name?: string }): Promise<AuthResult> {
      this.loading = true;
      try {
        const username = credentials.username.trim();
        const password = credentials.password;
        const res = await registerApi({ username, password, name: credentials.name });

        if (!res.ok) {
          this.lastError = res.message;
          this.clearSession(true);
          return { ok: false, message: res.message, code: res.code, retryAfterMs: res.retryAfterMs };
        }

        if (!res.data || !res.data.accessToken) {
          const message = "注册响应缺少凭证，可能是后端未启动或 API 代理未生效";
          this.lastError = message;
          this.clearSession(true);
          return { ok: false, message };
        }

        this.userName = normalizeName(res.data.user?.name || res.data.user?.id || username);
        this.userId = res.data.user?.id ?? null;
        this.setSession(res.data.accessToken, res.csrfToken ?? this.csrfToken);
        return { ok: true };
      } catch (err) {
        const message = err instanceof Error ? err.message : "注册请求失败，请检查网络或后端服务";
        this.clearSession(true);
        this.lastError = message;
        return { ok: false, message };
      } finally {
        this.loading = false;
      }
    },
    async refresh(opts?: { silent?: boolean }): Promise<AuthResult> {
      if (!this.csrfToken) return { ok: false, message: "缺少 CSRF Token，请重新登录" };
      const res = await refreshApi();
      if (!res.ok) {
        if (!opts?.silent) this.lastError = res.message;
        this.clearSession(true);
        return { ok: false, message: res.message };
      }

      this.setSession(res.data.accessToken, res.csrfToken ?? this.csrfToken);
      return { ok: true };
    },
    async fetchMe(opts?: { silent?: boolean }): Promise<AuthResult> {
      if (!this.token) return { ok: false, message: "未登录" };
      const res = await meApi();
      if (!res.ok) {
        if (!opts?.silent) this.lastError = res.message;
        // 避免卡在“假登录”状态
        this.clearSession(true);
        return { ok: false, message: res.message };
      }
      this.userName = normalizeName(res.data.name ?? res.data.id);
      this.userId = res.data.id;
      return { ok: true };
    },
    async logout(): Promise<void> {
      try {
        await logoutApi();
      } catch {
        // ignore network errors on logout
      }
      this.clearSession();
    },
    bindBackendTokenSync() {
      setAuthTokenSink(({ accessToken, csrfToken }) => {
        this.token = accessToken;
        this.csrfToken = csrfToken ?? null;
        this.loggedIn = Boolean(accessToken);
      });
      setAuthFailureSink(() => {
        this.clearSession(true);
        this.lastError = "登录已失效，请重新登录";
      });
    },
    async bootstrapFromStorage(): Promise<void> {
      const stored = loadStoredAuthTokens();
      if (stored) {
        setAuthTokens({ accessToken: stored.accessToken, csrfToken: stored.csrfToken });
      }

      if (this.token) {
        const meRes = await this.fetchMe({ silent: true });
        if (meRes.ok) return;
      }

      if (this.csrfToken) {
        const refRes = await this.refresh({ silent: true });
        if (refRes.ok) {
          await this.fetchMe({ silent: true });
          return;
        }
      }

      this.clearSession(true);
    },
  },
});
