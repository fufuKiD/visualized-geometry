<!-- src/components/GeometryToolSelector.vue -->
<template>
  <div
    :class="[
      'flex gap-1 p-1',
      orientation === 'vertical'
        ? 'flex-col items-stretch'
        : 'flex-row justify-around',
    ]"
  >
    <button
      v-for="tool in tools"
      :key="tool.id"
      type="button"
      class="inline-flex items-center justify-center rounded-md px-2 py-1.5 text-xs font-medium border border-transparent hover:border-sky-500/70 hover:bg-slate-800/80 transition"
      :class="
        currentTool === tool.id
          ? 'bg-sky-500 text-white shadow border-sky-500'
          : 'text-slate-200'
      "
      @click="selectTool(tool.id)"
    >
      <span class="mr-1">{{ tool.icon }}</span>
      <span class="hidden sm:inline">{{ tool.label }}</span>
      <span class="ml-1 text-[10px] text-slate-400">{{ tool.shortcut }}</span>
    </button>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useGeometryStore, type GeometryTool } from '@/stores/geometry';

const props = defineProps<{
  orientation?: 'vertical' | 'horizontal';
}>();

const orientation = computed(() => props.orientation ?? 'vertical');

const geometry = useGeometryStore();

const tools = [
  { id: 'point', label: '点', shortcut: '1', icon: '•' },
  { id: 'segment', label: '线段', shortcut: '2', icon: '／' },
  { id: 'circle', label: '圆', shortcut: '3', icon: '○' },
] as const;

type ToolId = (typeof tools)[number]['id'];

const currentTool = computed(() => geometry.currentTool as ToolId | undefined);

function selectTool(id: ToolId) {
  geometry.setCurrentTool(id as GeometryTool);
}
</script>
