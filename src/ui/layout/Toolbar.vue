<!-- src/ui/layout/Toolbar.vue -->
<template>
  <aside
    class="h-full w-20 flex flex-col border-r border-slate-800 bg-slate-900/95"
  >
    <div
      class="px-3 py-2 text-[11px] font-semibold tracking-wide text-slate-400"
    >
      工具
    </div>

    <div class="flex-1 flex flex-col items-center">
      <!-- 我们新做的几何工具选择组件 -->
      <GeometryToolSelector orientation="vertical" />
    </div>

    <!-- 下面可以放占位：组合图形、选择等后续 FR 再用 -->
    <!--
    <div class="px-3 py-2 text-[11px] text-slate-500">
      组合图形 · TODO
    </div>
    -->
  </aside>
</template>

<script setup lang="ts">
import GeometryToolSelector from "@/components/GeometryToolSelector.vue";
</script>
