<template>
  <div id="app">
    <h1>Visualized Geometry — FR1.1 点创建</h1>
    <div class="layout">
      <Toolbar />
      <Canvas />
    </div>
  </div>
</template>

<script setup lang="ts">
import Toolbar from './components/Toolbar.vue'  // 确认路径：从src/App.vue到src/components/
import Canvas from './components/Canvas.vue'
</script>

<style scoped>
#app {
  font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
  padding: 1rem;
  text-align: center;
}

.layout {
  display: flex;
  gap: 1rem;
  justify-content: center;
}

.layout > *:first-child {
  min-width: 260px;
}
</style>
