<template>
  <div class="toolbar">
    <!-- 点创建区域（FR1.1） -->
    <div class="field">
      <label>x 坐标表达式：</label>
      <input
        v-model="xInput"
        placeholder="例如：sqrt(2)"
        @keydown.enter.prevent="onCreatePoint"
      />
    </div>

    <div class="field">
      <label>y 坐标表达式：</label>
      <input
        v-model="yInput"
        placeholder="例如：pi/3"
        @keydown.enter.prevent="onCreatePoint"
      />
    </div>

    <button @click="onCreatePoint">创建点</button>

    <!-- 线段创建区域（FR1.2） -->
    <hr />

    <div class="field">
      <label>线段起点 x1：</label>
      <input
        v-model="x1Input"
        placeholder="例如：0"
        @keydown.enter.prevent="onCreateLine"
      />
    </div>

    <div class="field">
      <label>线段起点 y1：</label>
      <input
        v-model="y1Input"
        placeholder="例如：0"
        @keydown.enter.prevent="onCreateLine"
      />
    </div>

    <div class="field">
      <label>线段终点 x2：</label>
      <input
        v-model="x2Input"
        placeholder="例如：1"
        @keydown.enter.prevent="onCreateLine"
      />
    </div>

    <div class="field">
      <label>线段终点 y2：</label>
      <input
        v-model="y2Input"
        placeholder="例如：1"
        @keydown.enter.prevent="onCreateLine"
      />
    </div>

    <button @click="onCreateLine">创建线段</button>

    <!-- 圆创建区域（FR1.3） -->
    <hr />

    <div class="field">
      <label>圆心 x：</label>
      <input
        v-model="circleXInput"
        placeholder="例如：0"
        @keydown.enter.prevent="onCreateCircle"
      />
    </div>

    <div class="field">
      <label>圆心 y：</label>
      <input
        v-model="circleYInput"
        placeholder="例如：0"
        @keydown.enter.prevent="onCreateCircle"
      />
    </div>

    <div class="field">
      <label>半径 r：</label>
      <input
        v-model="circleRInput"
        placeholder="例如：1"
        @keydown.enter.prevent="onCreateCircle"
      />
    </div>

    <button @click="onCreateCircle">创建圆</button>

    <!-- 清空按钮 -->
    <hr />

    <button @click="onClear">清空画布</button>

    <p v-if="errorMessage" class="error">
      {{ errorMessage }}
    </p>
  </div>
</template>

<script setup lang="ts">
import { ref } from "vue";
// ✅ 推荐用 @ 别名，指向 src/
import { useGeometryStore } from "@/stores/geometry";

const store = useGeometryStore();

// 点相关输入
const xInput = ref("");
const yInput = ref("");

// 线段相关输入
const x1Input = ref("");
const y1Input = ref("");
const x2Input = ref("");
const y2Input = ref("");

// 圆相关输入
const circleXInput = ref("");
const circleYInput = ref("");
const circleRInput = ref("");

// 错误提示
const errorMessage = ref("");

// 创建点
function onCreatePoint(): void {
  errorMessage.value = "";

  // ❌ 不再显式写 AddPointResult 类型，交给 TS 推断
  const result = store.addPointFromInput(xInput.value, yInput.value);

  if (!result.ok) {
    errorMessage.value = result.message || "创建点失败，请检查输入";
    return;
  }

  xInput.value = "";
  yInput.value = "";
}

// 创建线段（FR1.2）
function onCreateLine(): void {
  errorMessage.value = "";

  const result = store.addLineFromInput(
    x1Input.value,
    y1Input.value,
    x2Input.value,
    y2Input.value
  );

  if (!result.ok) {
    errorMessage.value = result.message || "创建线段失败，请检查输入";
    return;
  }

  x1Input.value = "";
  y1Input.value = "";
  x2Input.value = "";
  y2Input.value = "";
}

// 创建圆
function onCreateCircle(): void {
  errorMessage.value = "";

  const result = store.addCircleFromInput(
    circleXInput.value,
    circleYInput.value,
    circleRInput.value
  );

  if (!result.ok) {
    errorMessage.value = result.message || "创建圆失败，请检查输入";
    return;
  }

  circleXInput.value = "";
  circleYInput.value = "";
  circleRInput.value = "";
}

function onClear(): void {
  store.clearAll();
  errorMessage.value = "";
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

hr {
  width: 100%;
  margin: 0.5rem 0;
}
</style>
