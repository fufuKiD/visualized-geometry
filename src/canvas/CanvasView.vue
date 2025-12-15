<template>
  <canvas ref="canvasRef" class="w-full h-full"></canvas>
</template>

<script setup lang="ts">
import { ref, onMounted, watchEffect } from 'vue'
import { useGeometryStore } from '@/stores/geometry'
import { renderScene } from './renderer/renderScene'

const canvasRef = ref<HTMLCanvasElement | null>(null)
const geometryStore = useGeometryStore()

let ctx: CanvasRenderingContext2D | null = null

// FR3.1 阶段最简单的 viewState
const viewState = {
  width: 0,
  height: 0,
}

// 先占位，FR3.3 / FR4 再用
const selectionState = {
  selectedIds: new Set<string>(),
}

onMounted(() => {
  if (!canvasRef.value) return

  const canvas = canvasRef.value
  ctx = canvas.getContext('2d')

  // 设置 canvas 像素尺寸（非常重要）
  viewState.width = canvas.clientWidth
  viewState.height = canvas.clientHeight
  canvas.width = viewState.width
  canvas.height = viewState.height
})

// ✅ CanvasView 的“唯一核心动作”
watchEffect(() => {
  if (!ctx) return
  renderScene(
    ctx,
    geometryStore.scene,
    viewState,
    selectionState
  )
})
</script>
