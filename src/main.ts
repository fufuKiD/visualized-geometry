// src/main.ts
import { createApp } from "vue";
import { createPinia } from "pinia";
import AppShell from "./ui/layout/AppShell.vue";

const app = createApp(AppShell);

const pinia = createPinia();
app.use(pinia);

app.mount("#app");
