<!-- src/components/ModeSwitch.vue -->
<template>
  <div
    class="inline-flex rounded-full border border-slate-700 bg-slate-800/70 p-0.5 text-xs"
  >
    <button
      type="button"
      class="px-2 py-1 rounded-full transition"
      :class="
        mode === 'basic'
          ? 'bg-sky-500 text-white shadow border border-sky-500'
          : 'text-slate-300'
      "
      @click="setMode('basic')"
    >
      基础模式
    </button>
    <button
      type="button"
      class="px-2 py-1 rounded-full transition"
      :class="
        mode === 'ai'
          ? 'bg-sky-500 text-white shadow border border-sky-500'
          : 'text-slate-300'
      "
      @click="setMode('ai')"
    >
      AI 模式
    </button>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useUiStore } from '@/stores/ui';

const ui = useUiStore();
const mode = computed(() => ui.mode);

function setMode(m: 'basic' | 'ai') {
  ui.setMode(m);
}
</script>
