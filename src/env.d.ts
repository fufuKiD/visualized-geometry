/// <reference types="vite/client" />

declare module "*.vue" {
  import type { DefineComponent } from "vue";
  const component: DefineComponent<{}, {}, any>;
  export default component;
}

interface ImportMetaEnv {
  readonly VITE_REASON_API_URL?: string;
  readonly VITE_REASON_API_BASE_URL?: string;
  readonly VITE_REASON_API_PATH?: string;
  readonly VITE_REASON_API_TIMEOUT_MS?: string;
  readonly VITE_REASON_API_MAX_RETRY?: string;
  readonly VITE_REASON_ALLOW_MOCK_FALLBACK?: string;
  readonly VITE_API_BASE_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
