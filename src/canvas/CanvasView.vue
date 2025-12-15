<template>
  <canvas ref="canvasRef" class="w-full h-full"></canvas>
</template>

<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount, watchEffect } from "vue";
import { useGeometryStore } from "@/stores/geometry";
import { renderScene } from "./renderer/renderScene";
import { createDefaultView, type ViewState } from "@/canvas/types";

const canvasRef = ref<HTMLCanvasElement | null>(null);
const geometryStore = useGeometryStore();

let ctx: CanvasRenderingContext2D | null = null;
let ro: ResizeObserver | null = null;

const viewState: ViewState = createDefaultView({ width: 0, height: 0 });

const selectionState = {
  selectedIds: new Set<string>(),
};

function syncCanvasSize(canvas: HTMLCanvasElement) {
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();

  const w = Math.max(1, Math.floor(rect.width * dpr));
  const h = Math.max(1, Math.floor(rect.height * dpr));

  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;

  viewState.viewport.width = w;
  viewState.viewport.height = h;
}

onMounted(() => {
  const canvas = canvasRef.value;
  if (!canvas) return;

  ctx = canvas.getContext("2d");
  if (!ctx) return;

  // 初次同步尺寸
  syncCanvasSize(canvas);

  // 监听容器尺寸变化（窗口缩放 / layout 变化）
  ro = new ResizeObserver(() => {
    syncCanvasSize(canvas);
  });
  ro.observe(canvas);
});

onBeforeUnmount(() => {
  ro?.disconnect();
  ro = null;
});

watchEffect(() => {
  if (!ctx) return;
  renderScene(ctx, geometryStore.scene, viewState, selectionState);
});
</script>
