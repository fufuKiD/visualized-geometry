<!-- src/components/ModeSwitch.vue -->
<template>
  <div class="inline-flex rounded-full p-0.5 text-xs mode-switch">
    <button
      type="button"
      class="px-2 py-1 rounded-full transition mode-pill"
      :class="mode === 'basic' ? 'is-active' : ''"
      @click="setMode('basic')"
    >
      基础模式
    </button>
    <button
      type="button"
      class="px-2 py-1 rounded-full transition mode-pill"
      :class="mode === 'ai' ? 'is-active' : ''"
      @click="setMode('ai')"
    >
      推理模式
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
