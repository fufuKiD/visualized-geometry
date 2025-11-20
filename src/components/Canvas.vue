<template>
  <div id="canvas-container">
    <canvas ref="canvasRef" width="600" height="400"></canvas>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { useGeometryStore, type Point } from '../stores/geometry'

const store = useGeometryStore()
const canvasRef = ref<HTMLCanvasElement | null>(null)
let ctx: CanvasRenderingContext2D | null = null

function drawAllPoints(): void {
  if (!ctx || !canvasRef.value) return

  const canvas = canvasRef.value
  ctx.clearRect(0, 0, canvas.width, canvas.height)

  store.points.forEach((p: Point) => {
    const x = 300 + p.x * 30
    const y = 200 - p.y * 30

    ctx.beginPath()
    ctx.arc(x, y, 4, 0, Math.PI * 2)
    ctx.fillStyle = '#2c3e50'
    ctx.fill()

    ctx.font = '12px sans-serif'
    ctx.fillText(p.id, x + 6, y - 6)
  })
}

onMounted(() => {
  const canvas = canvasRef.value
  if (!canvas) return

  const context = canvas.getContext('2d')
  if (!context) return

  ctx = context
  drawAllPoints()
})

watch(
  () => store.points,
  () => {
    drawAllPoints()
  },
  { deep: true }
)
</script>

<style scoped>
#canvas-container {
  border: 1px solid #ccc;
  display: inline-block;
}
</style>
