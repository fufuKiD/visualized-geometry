import { fileURLToPath, URL } from "node:url";

import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";

// https://vite.dev/config/
export default defineConfig({
  // 关闭 DevTools 插件，避免白屏 overlay
  plugins: [vue()],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },

  // ✅ Vitest 配置（让 @vue/test-utils 能 mount）
  test: {
    environment: "jsdom",
  },
});
