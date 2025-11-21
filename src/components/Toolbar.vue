<template>
  <div class="toolbar">
    <div class="field">
      <label>x 坐标表达式：</label>
      <input
        v-model="xInput"
        placeholder="例如：sqrt(2)"
        @keydown.enter.prevent="onCreate"
      />
    </div>

    <div class="field">
      <label>y 坐标表达式：</label>
      <input
        v-model="yInput"
        placeholder="例如：pi/3"
        @keydown.enter.prevent="onCreate"
      />
    </div>

    <button @click="onCreate">创建点</button>

    <!-- 新增：清空按钮 -->
    <button @click="onClear">清空画布</button>

    <p v-if="errorMessage" class="error">
      {{ errorMessage }}
    </p>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useGeometryStore, type AddPointResult } from '../stores/geometry'

const store = useGeometryStore()

const xInput = ref<string>('')
const yInput = ref<string>('')
const errorMessage = ref<string>('')

function onCreate(): void {
  errorMessage.value = ''

  const result: AddPointResult = store.addPointFromInput(xInput.value, yInput.value)

  if (result.ok === false) {
    errorMessage.value = result.message || '创建点失败，请检查输入'
    return
  }

  xInput.value = ''
  yInput.value = ''
}

function onClear(): void {
  store.clearAll()
}

</script>

<style scoped>
.toolbar {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding: 0.5rem;
}

.field {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

input {
  flex: 1;
  padding: 0.25rem 0.5rem;
}

button {
  align-self: flex-start;
  padding: 0.25rem 0.75rem;
  cursor: pointer;
}

.error {
  color: #c0392b;
  font-size: 0.85rem;
}
</style>
