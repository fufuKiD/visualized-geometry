<template>
  <div class="canvas-wrapper">
    <canvas ref="canvasRef" class="canvas-element"></canvas>
  </div>
</template>

<script setup lang="ts">
import { onMounted, onBeforeUnmount, ref, nextTick } from "vue";

const canvasRef = ref<HTMLCanvasElement | null>(null);

function drawDemo() {
  const canvas = canvasRef.value;
  if (!canvas) return;
  const rect = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  // 适配高 DPI
  canvas.width = rect.width * dpr;
  canvas.height = rect.height * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  // 清空
  ctx.clearRect(0, 0, rect.width, rect.height);

  // 画个坐标轴 + 一个测试点，至少能看到东西
  const cx = rect.width / 2;
  const cy = rect.height / 2;

  // 坐标轴
  ctx.strokeStyle = "#888";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, cy);
  ctx.lineTo(rect.width, cy);
  ctx.moveTo(cx, 0);
  ctx.lineTo(cx, rect.height);
  ctx.stroke();

  // 一个测试点
  ctx.fillStyle = "#1d4ed8";
  const r = 4;
  ctx.beginPath();
  ctx.arc(cx + 60, cy - 40, r, 0, Math.PI * 2);
  ctx.fill();

  // 标注文字
  ctx.fillStyle = "#111";
  ctx.font = "12px system-ui, -apple-system, BlinkMacSystemFont, sans-serif";
  ctx.fillText("Canvas ready", 10, 20);
}

function handleResize() {
  drawDemo();
}

onMounted(async () => {
  await nextTick();
  drawDemo();
  window.addEventListener("resize", handleResize);
});

onBeforeUnmount(() => {
  window.removeEventListener("resize", handleResize);
});
</script>

<style scoped>
.canvas-wrapper {
  width: 100%;
  height: 100%;
}

.canvas-element {
  width: 100%;
  height: 100%;
  display: block;
}
</style>
