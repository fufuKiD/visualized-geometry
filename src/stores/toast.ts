import { defineStore } from "pinia";

export type ToastType = "info" | "success" | "error";

export interface ToastItem {
  id: string;
  type: ToastType;
  message: string;
  duration: number;
}

function makeId(): string {
  const g = globalThis as any;
  if (g?.crypto?.randomUUID) return g.crypto.randomUUID();
  return `toast_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export const useToastStore = defineStore("toast", {
  state: () => ({
    toasts: [] as ToastItem[],
  }),
  actions: {
    push(message: string, type: ToastType = "info", duration = 2800): string {
      const id = makeId();
      this.toasts.push({ id, type, message, duration });
      window.setTimeout(() => this.remove(id), duration);
      return id;
    },
    remove(id: string) {
      this.toasts = this.toasts.filter((t) => t.id !== id);
    },
    info(message: string, duration?: number) {
      return this.push(message, "info", duration);
    },
    success(message: string, duration?: number) {
      return this.push(message, "success", duration);
    },
    error(message: string, duration?: number) {
      return this.push(message, "error", duration ?? 3200);
    },
  },
});
