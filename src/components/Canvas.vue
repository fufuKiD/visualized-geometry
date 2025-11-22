<template>
  <div id="canvas-container">
    <canvas ref="canvasRef" width="600" height="400"></canvas>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { useGeometryStore, type Point, type Line, type Circle } from '../stores/geometry'

const store = useGeometryStore()
const canvasRef = ref<HTMLCanvasElement | null>(null)
let ctx: CanvasRenderingContext2D | null = null

function drawAll(): void {
  if (!ctx || !canvasRef.value) return

  const canvas = canvasRef.value
  ctx.clearRect(0, 0, canvas.width, canvas.height)

  // 坐标转换简单版：原点在 (300, 200)，1 单位 = 30 像素
  const toScreen = (x: number, y: number) => {
    return {
      sx: 300 + x * 30,
      sy: 200 - y * 30
    }
  }

  // 画圆
  store.circles.forEach((c: Circle) => {
    const { sx: cx, sy: cy } = toScreen(c.x, c.y)
    const radius = c.r * 30  // 1 单位 = 30 像素

    ctx.beginPath()
    ctx.arc(cx, cy, radius, 0, Math.PI * 2)
    ctx.strokeStyle = '#e67e22'
    ctx.lineWidth = 2
    ctx.stroke()

    ctx.font = '12px sans-serif'
    ctx.fillStyle = '#e67e22'
    ctx.fillText(c.id, cx + radius + 6, cy - 6)
  })

  // 先画线段（这样线段在点的下面/上面都可以）
  store.lines.forEach((l: Line) => {
    const { sx: x1, sy: y1 } = toScreen(l.x1, l.y1)
    const { sx: x2, sy: y2 } = toScreen(l.x2, l.y2)

    ctx.beginPath()
    ctx.moveTo(x1, y1)
    ctx.lineTo(x2, y2)
    ctx.strokeStyle = '#3498db'
    ctx.lineWidth = 2
    ctx.stroke()

    // 在线段中点标一下 L1、L2…
    const mx = (x1 + x2) / 2
    const my = (y1 + y2) / 2
    ctx.font = '12px sans-serif'
    ctx.fillStyle = '#3498db'
    ctx.fillText(l.id, mx + 6, my - 6)
  })

  store.points.forEach((p: Point) => {
    const { sx: x, sy: y } = toScreen(p.x, p.y)

    ctx.beginPath()
    ctx.arc(x, y, 4, 0, Math.PI * 2)
    ctx.fillStyle = '#2c3e50'
    ctx.fill()

    ctx.font = '12px sans-serif'
    ctx.fillStyle = '#2c3e50'
    ctx.fillText(p.id, x + 6, y - 6)
  })
}

onMounted(() => {
  const canvas = canvasRef.value
  if (!canvas) return

  const context = canvas.getContext('2d')
  if (!context) return

  ctx = context
  drawAll()
})

watch(
  () => [store.points, store.lines, store.circles],
  () => {
    drawAll()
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
