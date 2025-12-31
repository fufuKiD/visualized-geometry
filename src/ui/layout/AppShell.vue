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
    <main class="flex-1 flex overflow-hidden min-h-0">
      <!-- 左侧工具栏 -->
      <aside
        class="hidden sm:flex w-72 md:w-80 flex-col border-r border-slate-800 bg-slate-900/95 overflow-y-auto min-h-0"
      >
        <div class="flex-1 flex flex-col min-h-0">
          <div class="px-3 py-2 text-[11px] font-semibold tracking-wide text-slate-400">
            工具
          </div>
          <div class="flex flex-col items-center py-3">
            <GeometryToolSelector orientation="vertical" />
          </div>
          <div class="px-3 pb-3 text-[11px] text-slate-300 space-y-3 w-full flex-1 overflow-y-auto">
          <div class="flex items-center justify-between">
            <div class="text-xs font-semibold text-slate-200">组合模板</div>
            <div class="text-[10px] text-indigo-300">多边形 & 平行系</div>
          </div>
          <div class="grid grid-cols-1 gap-2">
            <button
              v-for="tpl in templateOptions"
              :key="tpl.key"
              type="button"
              class="w-full rounded-md border border-slate-700 px-2 py-1 text-[11px] text-slate-200 hover:bg-slate-800/60"
              @click="createTemplate(tpl.key)"
            >
              {{ tpl.label }}（默认参数）
            </button>
          </div>

          <div class="rounded-md border border-slate-800 bg-slate-900/70 p-2 space-y-2">
            <div class="flex items-center justify-between text-xs text-slate-200">
              <span>参数化模板</span>
              <span class="text-[10px] text-slate-500">宽/高/边长可调</span>
            </div>
            <select
              v-model="paramTemplateKey"
              class="w-full rounded-md bg-slate-800/80 border border-slate-700 px-2 py-1 text-[11px] text-slate-100 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            >
              <option v-for="tpl in templateOptions" :key="tpl.key" :value="tpl.key">
                {{ tpl.label }}
              </option>
            </select>
            <div class="grid grid-cols-2 gap-2">
              <label
                v-for="field in activeParamFields"
                :key="field.key"
                class="flex flex-col gap-1 text-[11px] text-slate-200"
              >
                <span>{{ field.label }}</span>
                <input
                  v-model="paramInputs[field.key]"
                  type="number"
                  step="0.1"
                  :min="field.key === 'angleDeg' ? 0 : 0.1"
                  class="w-full rounded-md bg-slate-800/80 border border-slate-700 px-2 py-1 text-[11px] text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  :placeholder="field.placeholder"
                />
              </label>
            </div>
            <button
              type="button"
              class="w-full rounded-md border border-indigo-500/70 bg-indigo-600/80 px-2 py-1 text-[11px] font-semibold text-white hover:bg-indigo-600"
              @click="createTemplateWithParams"
            >
              按参数生成
            </button>
            <div v-if="paramError" class="text-[10px] text-rose-300">
              {{ paramError }}
            </div>
            <p class="text-[10px] leading-relaxed text-slate-500">
              所有字段需为正数，未填则使用默认值。
            </p>
          </div>

          <div class="rounded-md border border-slate-800 bg-slate-900/70 p-2 space-y-2">
            <div class="flex items-center justify-between text-xs text-slate-200">
              <span>自定义多边形</span>
              <span class="text-[10px] text-slate-500">输入坐标对</span>
            </div>
            <input
              v-model="customPointsInput"
              type="text"
              class="w-full rounded-md bg-slate-800/80 border border-slate-700 px-2 py-1 text-[11px] text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              placeholder="-2,0; 2,0; 0,2.5"
              @keyup.enter="createCustomComposite"
            />
            <div class="flex items-start justify-between gap-2">
              <p class="text-[10px] leading-relaxed text-slate-500">
                以分号分隔点，逗号分隔坐标；至少三个点会自动闭合轮廓。
              </p>
              <button
                type="button"
                class="whitespace-nowrap rounded-md border border-indigo-500/70 bg-indigo-600/80 px-2 py-1 text-[11px] font-semibold text-white hover:bg-indigo-600"
                @click="createCustomComposite"
              >
                生成
              </button>
            </div>
            <div v-if="customError" class="text-[10px] text-rose-300">
              {{ customError }}
            </div>
          </div>
        </div>
        </div>
      </aside>

      <!-- 中间 Canvas -->
      <section class="flex-1 relative bg-slate-900 min-h-0">
        <CanvasView class="w-full h-full" />

        <!-- 小屏：底部工具栏 -->
        <div
          class="sm:hidden fixed inset-x-0 bottom-0 border-t border-slate-800 bg-slate-900/95"
        >
          <GeometryToolSelector orientation="horizontal" />

          <div class="px-3 py-2 grid grid-cols-2 gap-2 text-[11px]">
            <button
              v-for="tpl in templateOptions"
              :key="tpl.key"
              type="button"
              class="rounded-md border border-slate-700 px-2 py-1 text-slate-200 hover:bg-slate-800/60"
              @click="createTemplate(tpl.key)"
            >
              {{ tpl.label }}
            </button>
          </div>

          <div class="px-3 pb-3 space-y-2">
            <div class="text-[11px] font-semibold text-slate-200">参数化模板</div>
            <select
              v-model="paramTemplateKey"
              class="w-full rounded-md bg-slate-800/80 border border-slate-700 px-2 py-1 text-[11px] text-slate-100 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            >
              <option v-for="tpl in templateOptions" :key="tpl.key" :value="tpl.key">
                {{ tpl.label }}
              </option>
            </select>
            <div class="grid grid-cols-2 gap-2">
              <label
                v-for="field in activeParamFields"
                :key="field.key"
                class="flex flex-col gap-1 text-[11px] text-slate-200"
              >
                <span>{{ field.label }}</span>
                <input
                  v-model="paramInputs[field.key]"
                  type="number"
                  step="0.1"
                  min="0.1"
                  class="w-full rounded-md bg-slate-800/80 border border-slate-700 px-2 py-1 text-[11px] text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  :placeholder="field.placeholder"
                />
              </label>
            </div>
            <button
              type="button"
              class="w-full rounded-md border border-indigo-500/70 bg-indigo-600/80 px-2 py-1 text-[11px] font-semibold text-white hover:bg-indigo-600"
              @click="createTemplateWithParams"
            >
              按参数生成
            </button>
            <div v-if="paramError" class="text-[10px] text-rose-300">
              {{ paramError }}
            </div>
            <p class="text-[10px] leading-relaxed text-slate-500">
              所有字段需为正数，未填则使用默认值。
            </p>
          </div>

          <div class="px-3 pb-3 space-y-2">
            <div class="text-[11px] font-semibold text-slate-200">自定义多边形</div>
            <input
              v-model="customPointsInput"
              type="text"
              class="w-full rounded-md bg-slate-800/80 border border-slate-700 px-2 py-1 text-[11px] text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              placeholder="-2,0; 2,0; 0,2.5"
              @keyup.enter="createCustomComposite"
            />
            <button
              type="button"
              class="w-full rounded-md border border-indigo-500/70 bg-indigo-600/80 px-2 py-1 text-[11px] font-semibold text-white hover:bg-indigo-600"
              @click="createCustomComposite"
            >
              生成组合图形
            </button>
            <div v-if="customError" class="text-[10px] text-rose-300">
              {{ customError }}
            </div>
            <p class="text-[10px] leading-relaxed text-slate-500">
              示例：-2,0; 2,0; 0,2.5; -1,1.5
            </p>
          </div>
        </div>
      </section>

      <!-- 右侧属性 / AI 面板（≥md） -->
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
              {{ ui.mode === "basic" ? "属性" : "AI 推理" }}
            </span>
            <span class="text-[10px] text-slate-500">
              {{ ui.mode === "basic" ? "FR7" : "FR8" }}
            </span>
          </header>

          <div class="flex-1 overflow-y-auto">
            <PropertiesPanelBasic v-if="ui.mode === 'basic'" />
            <PropertiesPanelAI v-else />
          </div>
        </div>
      </aside>

      <!-- 小屏：右侧抽屉 -->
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
                {{ ui.mode === "basic" ? "属性" : "AI 推理" }}
              </span>
              <span class="text-[10px] text-slate-500">
                {{ ui.mode === "basic" ? "FR7" : "FR8" }}
              </span>
            </header>

            <div class="flex-1 overflow-y-auto">
              <PropertiesPanelBasic v-if="ui.mode === 'basic'" />
              <PropertiesPanelAI v-else />
            </div>
          </div>
        </aside>
      </transition>
    </main>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from "vue";

import CanvasView from "../../canvas/CanvasView.vue";
import ModeSwitch from "../../components/ModeSwitch.vue";
import GeometryToolSelector from "../../components/GeometryToolSelector.vue";
import { useUiStore } from "../../stores/ui";

import PropertiesPanelBasic from "../panels/PropertiesPanelBasic.vue";
import PropertiesPanelAI from "../panels/PropertiesPanelAI.vue";

// ✅ 新增：启动自动恢复
import { useGeometryStore } from "@/stores/geometry";

const ui = useUiStore();
const geometry = useGeometryStore();

type TemplateKey =
  | "right_triangle"
  | "rectangle"
  | "isosceles_triangle"
  | "equilateral_triangle"
  | "square"
  | "parallelogram"
  | "trapezoid_isosceles"
  | "trapezoid_right"
  | "triangle_2s1a"
  | "circle_chord"
  | "circle_tangent";

const templateOptions: { key: TemplateKey; label: string }[] = [
  { key: "right_triangle", label: "直角三角形" },
  { key: "isosceles_triangle", label: "等腰三角形" },
  { key: "equilateral_triangle", label: "等边三角形" },
  { key: "rectangle", label: "矩形" },
  { key: "square", label: "正方形" },
  { key: "parallelogram", label: "平行四边形" },
  { key: "trapezoid_isosceles", label: "等腰梯形" },
  { key: "trapezoid_right", label: "直角梯形" },
  { key: "triangle_2s1a", label: "两边一角三角形" },
  { key: "circle_chord", label: "圆 + 弦" },
  { key: "circle_tangent", label: "圆 + 切线" },
];

const customPointsInput = ref("-2,0; 2,0; 0,2.5");
const paramTemplateKey = ref<TemplateKey>("rectangle");
const paramError = ref<string | null>(null);
const customError = ref<string | null>(null);

type ParamKey =
  | "width"
  | "height"
  | "side"
  | "base"
  | "top"
  | "offset"
  | "angleDeg"
  | "sideA"
  | "sideB"
  | "radius"
  | "chord"
  | "tangentLength";
type ParamInputs = Partial<Record<ParamKey, string>>;

const paramInputs = reactive<ParamInputs>({
  width: "4",
  height: "2",
  side: "3",
  base: "5",
  top: "3",
  offset: "1",
  angleDeg: "60",
  sideA: "4",
  sideB: "3",
  radius: "3",
  chord: "4",
  tangentLength: "6",
});

const paramSchema: Record<TemplateKey, { fields: { key: ParamKey; label: string; placeholder: string }[] }> = {
  right_triangle: {
    fields: [
      { key: "base", label: "底边", placeholder: "4" },
      { key: "height", label: "高", placeholder: "2.5" },
    ],
  },
  rectangle: {
    fields: [
      { key: "width", label: "宽", placeholder: "4" },
      { key: "height", label: "高", placeholder: "2" },
    ],
  },
  isosceles_triangle: {
    fields: [
      { key: "base", label: "底边", placeholder: "4" },
      { key: "height", label: "高", placeholder: "2.5" },
    ],
  },
  equilateral_triangle: {
    fields: [{ key: "side", label: "边长", placeholder: "3" }],
  },
  square: {
    fields: [{ key: "side", label: "边长", placeholder: "3" }],
  },
  parallelogram: {
    fields: [
      { key: "width", label: "底边", placeholder: "4" },
      { key: "height", label: "高", placeholder: "2" },
      { key: "offset", label: "偏移", placeholder: "1" },
    ],
  },
  trapezoid_isosceles: {
    fields: [
      { key: "base", label: "下底", placeholder: "5" },
      { key: "top", label: "上底", placeholder: "3" },
      { key: "height", label: "高", placeholder: "2" },
    ],
  },
  trapezoid_right: {
    fields: [
      { key: "base", label: "下底", placeholder: "5" },
      { key: "top", label: "上底", placeholder: "3" },
      { key: "height", label: "高", placeholder: "2" },
    ],
  },
  triangle_2s1a: {
    fields: [
      { key: "sideA", label: "边 A", placeholder: "4" },
      { key: "sideB", label: "边 B", placeholder: "3" },
      { key: "angleDeg", label: "夹角(°)", placeholder: "60" },
    ],
  },
  circle_chord: {
    fields: [
      { key: "radius", label: "半径", placeholder: "3" },
      { key: "chord", label: "弦长", placeholder: "4" },
      { key: "angleDeg", label: "旋转角(°)", placeholder: "0" },
    ],
  },
  circle_tangent: {
    fields: [
      { key: "radius", label: "半径", placeholder: "3" },
      { key: "tangentLength", label: "切线长", placeholder: "6" },
      { key: "angleDeg", label: "旋转角(°)", placeholder: "0" },
    ],
  },
};

const activeParamFields = computed(() => paramSchema[paramTemplateKey.value].fields);

onMounted(() => {
  // ✅ 刷新/重开页面：自动恢复 lastOpened 或最新存档
  const res = geometry.loadLastOpenedOrLatest();

  // 不强制提示，避免打扰；你要排查可以临时打开下面日志
  // console.log("[VG] auto-restore:", res);
});

function createTemplate(templateKey: TemplateKey) {
  geometry.createCompositeFromTemplate(templateKey);
}

function createTemplateWithParams() {
  const fields = paramSchema[paramTemplateKey.value]?.fields ?? [];
  paramError.value = null;
  const payload: Record<ParamKey, number> = {} as any;

  for (const field of fields) {
    const raw = paramInputs[field.key];
    const n = Number(raw);
    const isAngle = field.key === "angleDeg";
    const valid = Number.isFinite(n) && (isAngle ? n >= 0 : n > 0);
    if (!valid) {
      paramError.value = `${field.label} 需为${isAngle ? "非负数" : "正数"}`;
      return;
    }
    payload[field.key] = n;
  }

  const res = geometry.createCompositeFromTemplate(paramTemplateKey.value, payload);
  if (!res.ok) {
    paramError.value = res.message ?? "创建组合图形失败";
  } else {
    paramError.value = null;
  }
}

type ParsedPointsResult =
  | { ok: true; points: { x: number; y: number }[] }
  | { ok: false; message: string };

function parseCustomPoints(raw: string): ParsedPointsResult {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: false, message: "请先输入坐标" };

  const parts = trimmed.split(/[;\n]+/).map((p) => p.trim()).filter(Boolean);
  if (parts.length < 3) return { ok: false, message: "至少需要三个点" };

  const points: { x: number; y: number }[] = [];
  for (const part of parts) {
    const [xs, ys] = part.split(",").map((s) => s.trim());
    const x = Number(xs);
    const y = Number(ys);
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      return { ok: false, message: `坐标格式有误：${part}` };
    }
    points.push({ x, y });
  }

  return { ok: true, points };
}

function createCustomComposite() {
  const parsed = parseCustomPoints(customPointsInput.value);
  customError.value = null;
  if (!parsed.ok) {
    customError.value = parsed.message;
    return;
  }

  const res = geometry.createCompositeFromPoints(parsed.points, "custom_polygon");
  if (!res.ok) {
    customError.value = res.message ?? "创建组合图形失败";
    return;
  }

  customPointsInput.value = "";
}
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
