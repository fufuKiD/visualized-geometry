// src/main.ts
import { createApp } from "vue";
import { createPinia } from "pinia";
import AppShell from "./ui/layout/AppShell.vue";
import "./assets/main.css";  // 关键：确保引了这个文件

const app = createApp(AppShell);

const pinia = createPinia();
app.use(pinia);

app.mount("#app");

// 移除预加载态，恢复过渡效果
document.body.classList.remove("preload");
