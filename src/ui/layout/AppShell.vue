<template>
  <div class="min-h-screen flex flex-col bg-slate-900 text-slate-100">
    <!-- 顶部栏：标题 + 模式切换 -->
    <header
      class="h-12 flex items-center justify-between px-4 border-b border-slate-800 bg-slate-900/80 backdrop-blur"
    >
      <div class="flex items-center gap-2">
        <span class="font-semibold tracking-tight">Visualized Geometry</span>
        <span class="text-[10px] text-slate-500 hidden sm:inline">v2</span>
      </div>

      <div class="flex items-center gap-2">
        <!-- 模式切换（basic / ai），内部已连到 ui store -->
        <ModeSwitch />

        <!-- 小屏：属性面板开关 -->
        <button
          type="button"
          class="sm:hidden inline-flex items-center rounded-md border border-slate-700/70 px-2 py-1 text-[11px] text-slate-200 bg-slate-800/80"
          @click="ui.toggleRightPanel()"
        >
          <span class="mr-1">属性</span>
          <span v-if="ui.isRightPanelOpen" class="text-slate-400">收起</span>
          <span v-else class="text-slate-400">展开</span>
        </button>
      </div>
    </header>

    <!-- 主体区域：左工具栏 + 中间 Canvas + 右属性面板 -->
    <main class="flex-1 flex overflow-hidden">
      <!-- 左侧工具栏：≥sm 显示 -->
      <aside
        class="hidden sm:flex w-16 sm:w-20 flex-col border-r border-slate-800 bg-slate-900/95"
      >
        <div class="px-3 py-2 text-[11px] font-semibold tracking-wide text-slate-400">
          工具
        </div>
        <div class="flex-1 flex flex-col items-center py-3">
          <GeometryToolSelector orientation="vertical" />
        </div>

        <div class="px-3 pb-3 text-[11px] text-slate-500">
          组合图形（后续 FR）
        </div>
      </aside>

      <!-- 中间 Canvas 区域 -->
      <section class="flex-1 relative bg-slate-900">
        <CanvasView class="w-full h-full" />

        <!-- 小屏：底部工具栏 -->
        <div
          class="sm:hidden fixed inset-x-0 bottom-0 border-t border-slate-800 bg-slate-900/95"
        >
          <GeometryToolSelector orientation="horizontal" />
        </div>
      </section>

      <!-- 右侧属性面板：≥md 固定显示 -->
      <aside
        class="hidden md:flex w-80 max-w-xs border-l border-slate-800 bg-slate-900/95"
      >
        <div class="flex flex-col h-full w-full">
          <header
            class="px-3 py-2 border-b border-slate-800 flex items-center justify-between"
          >
            <span
              class="font-semibold text-xs tracking-wide uppercase text-slate-400"
            >
              属性 / 推理
            </span>
            <span class="text-[10px] text-slate-500">FR7.2 / FR8 TODO</span>
          </header>

          <div
            class="flex-1 overflow-y-auto p-3 space-y-3 text-xs text-slate-300"
          >
            <p class="text-slate-400">
              这里会在 FR7.2 中展示选中图元的属性，在 FR8 中展示 AI 推理结果。
            </p>
            <ul class="list-disc list-inside space-y-1 text-slate-400">
              <li>点 / 线段 / 圆 / 组合图形的属性</li>
              <li>当前场景中的几何关系列表</li>
              <li>AI 推理步骤与结论</li>
            </ul>
          </div>
        </div>
      </aside>

      <!-- 小屏：右侧属性面板抽屉 -->
      <transition name="slide-right">
        <aside
          v-if="ui.isRightPanelOpen"
          class="sm:hidden fixed inset-y-12 right-0 w-72 max-w-full bg-slate-900 border-l border-slate-800 z-40"
        >
          <div class="flex flex-col h-full w-full">
            <header
              class="px-3 py-2 border-b border-slate-800 flex items-center justify-between"
            >
              <span
                class="font-semibold text-xs tracking-wide uppercase text-slate-400"
              >
                属性 / 推理
              </span>
              <span class="text-[10px] text-slate-500">FR7.2 / FR8 TODO</span>
            </header>

            <div
              class="flex-1 overflow-y-auto p-3 space-y-3 text-xs text-slate-300"
            >
              <p class="text-slate-400">
                这里会在 FR7.2 中展示选中图元的属性，在 FR8 中展示 AI 推理结果。
              </p>
              <ul class="list-disc list-inside space-y-1 text-slate-400">
                <li>点 / 线段 / 圆 / 组合图形的属性</li>
                <li>当前场景中的几何关系列表</li>
                <li>AI 推理步骤与结论</li>
              </ul>
            </div>
          </div>
        </aside>
      </transition>
    </main>
  </div>
</template>

<script setup lang="ts">
import CanvasView from "../../canvas/CanvasView.vue";
import ModeSwitch from "../../components/ModeSwitch.vue";
import GeometryToolSelector from "../../components/GeometryToolSelector.vue";
import { useUiStore } from "../../stores/ui";

const ui = useUiStore();
</script>

<style scoped>
.slide-right-enter-active,
.slide-right-leave-active {
  transition: transform 0.18s ease-out, opacity 0.18s ease-out;
}
.slide-right-enter-from,
.slide-right-leave-to {
  transform: translateX(100%);
  opacity: 0;
}
</style>
