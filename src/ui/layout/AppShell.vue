<template>
  <div class="app-shell">
    <!-- 顶部栏：标题 + 模式切换 -->
    <header class="app-header">
      <div class="app-header-left">
        <span class="app-title">Visualized Geometry</span>
      </div>
      <div class="app-header-right">
        <button class="mode-btn">基础模式</button>
        <button class="mode-btn">AI 推理模式</button>
      </div>
    </header>

    <div class="app-body">
      <!-- 左侧工具栏 -->
      <aside class="sidebar sidebar-left">
        <div class="sidebar-section">
          <div class="sidebar-title">工具栏</div>
          <ul class="sidebar-list">
            <li>点</li>
            <li>线段</li>
            <li>圆</li>
            <li>组合图形</li>
          </ul>
        </div>
      </aside>

      <!-- 中间 Canvas 区域 -->
      <main class="canvas-container">
        <CanvasView />
      </main>

      <!-- 右侧属性/AI 面板 -->
      <aside class="sidebar sidebar-right">
        <div class="sidebar-section">
          <div class="sidebar-title">属性 / 推理</div>
          <p class="sidebar-text">
            这里将显示选中图形的属性、几何关系和 AI 推理结果。
          </p>
        </div>
      </aside>
    </div>
  </div>
</template>

<script setup lang="ts">
import CanvasView from "../../canvas/CanvasView.vue";
</script>

<style scoped>
.app-shell {
  display: flex;
  flex-direction: column;
  height: 100vh;
  font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI",
    sans-serif;
}

/* 顶部栏 */
.app-header {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 16px;
  border-bottom: 1px solid #e5e7eb;
  background-color: #f9fafb;
}

.app-title {
  font-weight: 600;
  font-size: 15px;
}

.mode-btn {
  margin-left: 8px;
  padding: 4px 10px;
  font-size: 12px;
  border-radius: 4px;
  border: 1px solid #d1d5db;
  background-color: #ffffff;
  cursor: pointer;
}

.mode-btn:hover {
  background-color: #f3f4f6;
}

/* 主体区域：三栏布局 */
.app-body {
  flex: 1 1 auto;
  display: flex;
  min-height: 0; /* 让子元素 flex:1 真正生效 */
}

/* 左右侧栏 */
.sidebar {
  flex: 0 0 200px;
  border-right: 1px solid #e5e7eb;
  padding: 8px;
  background-color: #f9fafb;
  box-sizing: border-box;
  overflow: auto;
}

.sidebar-right {
  border-right: none;
  border-left: 1px solid #e5e7eb;
}

.sidebar-section + .sidebar-section {
  margin-top: 12px;
}

.sidebar-title {
  font-size: 13px;
  font-weight: 600;
  margin-bottom: 4px;
}

.sidebar-list {
  list-style: none;
  margin: 0;
  padding: 0;
  font-size: 13px;
}

.sidebar-list li {
  margin: 2px 0;
}

.sidebar-text {
  font-size: 13px;
  color: #4b5563;
}

/* 中间 Canvas 容器 */
.canvas-container {
  flex: 1 1 auto;
  min-width: 0;
  min-height: 0;
}
</style>
