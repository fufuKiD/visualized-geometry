// src/stores/view.ts
import { defineStore } from "pinia";
import type { Vec2 } from "@/canvas/types";

export const useViewStore = defineStore("view", {
  state: () => ({
    center: { x: 0, y: 0 } as Vec2,
    zoom: 80,
    viewMode: "plain" as "plain" | "grid",
  }),

  actions: {
    setView(center: Vec2, zoom: number) {
      this.center = { x: center.x, y: center.y };
      this.zoom = zoom;
    },
    setViewMode(mode: "plain" | "grid") {
      this.viewMode = mode;
    },
    setCenter(center: Vec2) {
      this.center = { x: center.x, y: center.y };
    },
    setZoom(zoom: number) {
      this.zoom = zoom;
    },
    reset() {
      this.center = { x: 0, y: 0 };
      this.zoom = 80;
      this.viewMode = "plain";
    },
  },
});
