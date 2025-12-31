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

        <!-- 桌面：左创建开关 -->
        <button
          type="button"
          class="hidden sm:inline-flex items-center rounded-md border border-slate-700/70 px-2 py-1 text-[11px] text-slate-200 bg-slate-800/80"
          @click="leftOpen = !leftOpen"
        >
          <span class="mr-1">创建</span>
          <span class="text-slate-400">{{ leftOpen ? "收起" : "展开" }}</span>
        </button>

        <!-- 桌面：右面板开关，文案随模式变化 -->
        <button
          type="button"
          class="hidden sm:inline-flex items-center rounded-md border border-slate-700/70 px-2 py-1 text-[11px] text-slate-200 bg-slate-800/80"
          @click="toggleRight()"
        >
          <span class="mr-1">{{ ui.mode === 'ai' ? 'AI 面板' : '属性/关系' }}</span>
          <span class="text-slate-400">{{ rightOpen ? '收起' : '展开' }}</span>
        </button>

        <!-- 小屏：右侧抽屉开关（随模式变文案） -->
        <button
          type="button"
          class="sm:hidden inline-flex items-center rounded-md border border-slate-700/70 px-2 py-1 text-[11px] text-slate-200 bg-slate-800/80"
          @click="toggleRight()"
        >
          <span class="mr-1">{{ ui.mode === 'ai' ? 'AI 面板' : '属性' }}</span>
          <span v-if="rightOpen" class="text-slate-400">收起</span>
          <span v-else class="text-slate-400">展开</span>
        </button>

        <!-- 选中态指示 + 快速删除 -->
        <div class="hidden sm:flex items-center gap-2 ml-2 text-[11px] text-slate-300">
          <span class="px-2 py-1 rounded border border-slate-700/70 bg-slate-800/60">
            选中：{{ selectedLabel }}
          </span>
          <button
            type="button"
            class="px-2 py-1 rounded border border-rose-600/70 text-rose-100 bg-rose-700/70 hover:bg-rose-700 disabled:opacity-40 disabled:cursor-not-allowed"
            :disabled="!selectedId"
            @click="onDeleteSelected"
          >删除</button>
        </div>
      </div>
    </header>

    <!-- 主体：Canvas 全宽，左右侧栏为覆盖式，不挤压画布 -->
    <main class="relative flex-1 min-h-0 bg-slate-900">
      <CanvasView class="w-full h-full" />

      <!-- 左侧浮层（桌面） -->
      <transition name="slide-left">
        <aside
          v-if="leftOpen"
          class="hidden sm:flex flex-col absolute inset-y-0 left-0 w-80 max-w-sm border-r border-slate-800 bg-slate-900/95 shadow-xl z-40"
        >
          <div class="px-3 py-2 flex items-center justify-between border-b border-slate-800 text-[11px] font-semibold text-slate-300">
            <span>创建</span>
            <button type="button" class="text-slate-400 hover:text-slate-200" @click="leftOpen = false">收起</button>
          </div>

          <div class="flex-1 overflow-y-auto px-3 py-3 space-y-3 text-[11px] text-slate-300">
            <div class="rounded-md border border-slate-800 bg-slate-900/70 p-2 space-y-2">
              <div class="flex items-center justify-between text-xs text-slate-200">
                <span>交互创建</span>
                <span class="text-[10px] text-slate-500">点/线段/圆</span>
              </div>
              <div class="grid grid-cols-3 gap-2">
                <button type="button" class="rounded-md border border-slate-700 px-2 py-1 text-[11px] hover:bg-slate-800/60" @click="geometry.setCurrentTool('point')">点</button>
                <button type="button" class="rounded-md border border-slate-700 px-2 py-1 text-[11px] hover:bg-slate-800/60" @click="geometry.setCurrentTool('segment')">线段</button>
                <button type="button" class="rounded-md border border-slate-700 px-2 py-1 text-[11px] hover:bg-slate-800/60" @click="geometry.setCurrentTool('circle')">圆</button>
              </div>
              <p class="text-[10px] leading-relaxed text-slate-500">选择工具后直接在画布点选/拖拽创建；生成后自动选中。</p>
            </div>

            <div class="rounded-md border border-slate-800 bg-slate-900/70 p-2 space-y-2">
              <div class="text-xs text-slate-200 font-semibold">表达式创建点</div>
              <div class="grid grid-cols-2 gap-2">
                <label class="block">
                  <div class="text-[10px] text-slate-400 mb-1">xExpr</div>
                  <input v-model="newX" class="w-full rounded border border-slate-700 bg-slate-950/40 px-2 py-1 text-[11px] font-mono text-slate-100 outline-none focus:border-sky-500/70" placeholder="e.g. 1/2, sqrt(2), pi" @keydown.enter.prevent="createPoint" />
                </label>
                <label class="block">
                  <div class="text-[10px] text-slate-400 mb-1">yExpr</div>
                  <input v-model="newY" class="w-full rounded border border-slate-700 bg-slate-950/40 px-2 py-1 text-[11px] font-mono text-slate-100 outline-none focus:border-sky-500/70" placeholder="e.g. 0, -1, pi/3" @keydown.enter.prevent="createPoint" />
                </label>
              </div>
              <div class="flex items-center gap-2">
                <button type="button" class="text-xs px-2 py-1 rounded border border-slate-600 hover:border-sky-500/70 hover:bg-slate-800/60" @click="createPoint">创建点</button>
                <button type="button" class="text-xs px-2 py-1 rounded border border-slate-700 text-slate-300 hover:bg-slate-800/40" @click="resetCreateForm">重置</button>
              </div>
              <div v-if="createError" class="text-[10px] text-rose-300">{{ createError }}</div>
            </div>

            <div class="rounded-md border border-slate-800 bg-slate-900/70 p-2 space-y-2">
              <div class="flex items-center justify-between text-xs font-semibold text-slate-200">
                <span>模板（默认参数）</span>
                <span class="text-[10px] text-slate-500">分类可折叠</span>
              </div>
              <div class="text-[10px] text-slate-500">点击立即生成，自动选中。</div>
              <div class="space-y-2">
                <div v-for="group in templateGroups" :key="group.key" class="rounded border border-slate-800/80 bg-slate-950/30">
                  <button type="button" class="w-full flex items-center justify-between px-2 py-1 text-left text-[12px] text-slate-200 hover:bg-slate-800/40" @click="groupOpen[group.key] = !groupOpen[group.key]">
                    <span>{{ group.label }}</span>
                    <span class="text-[10px] text-slate-500">{{ groupOpen[group.key] ? '收起' : '展开' }}</span>
                  </button>
                  <div v-if="groupOpen[group.key]" class="p-2 space-y-1 border-t border-slate-800/80">
                    <button v-for="tplKey in group.items" :key="tplKey" type="button" class="w-full rounded-md border border-slate-700 px-2 py-1 text-[11px] text-slate-200 hover:bg-slate-800/60" @click="createTemplate(tplKey as TemplateKey)">{{ templateLabel(tplKey as TemplateKey) }}（默认）</button>
                  </div>
                </div>
              </div>
            </div>

            <div class="rounded-md border border-slate-800 bg-slate-900/70 p-2 space-y-2">
              <div class="flex items-center justify-between text-xs font-semibold text-slate-200">
                <span>模板（参数创建）</span>
                <label class="inline-flex items-center gap-2 text-[10px] text-slate-200 select-none">
                  <input type="checkbox" v-model="autoCenterOnCreate" class="accent-indigo-500" />
                  <span>生成后自动居中</span>
                </label>
              </div>
              <select v-model="paramTemplateKey" class="w-full rounded-md bg-slate-800/80 border border-slate-700 px-2 py-1 text-[11px] text-slate-100 focus:outline-none focus:ring-1 focus:ring-indigo-500">
                <option v-for="tpl in templateOptions" :key="tpl.key" :value="tpl.key">{{ tpl.label }}</option>
              </select>
              <div class="grid grid-cols-2 gap-2">
                <label v-for="field in activeParamFields" :key="field.key" class="flex flex-col gap-1 text-[11px] text-slate-200">
                  <span>{{ field.label }}</span>
                  <input v-model="paramInputs[field.key]" type="number" step="0.1" :min="field.key === 'angleDeg' ? 0 : 0.1" class="w-full rounded-md bg-slate-800/80 border border-slate-700 px-2 py-1 text-[11px] text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-indigo-500" :placeholder="field.placeholder" />
                </label>
              </div>
              <div class="flex items-center justify-between gap-2 text-[11px] text-slate-200">
                <span class="text-slate-400">数值需为正数；角度可为 0</span>
                <button type="button" class="rounded-md border border-indigo-500/70 bg-indigo-600/80 px-2 py-1 text-[11px] font-semibold text-white hover:bg-indigo-600" @click="createTemplateWithParams">按参数生成</button>
              </div>
              <div v-if="paramError" class="text-[10px] text-rose-300">{{ paramError }}</div>
            </div>

            <div class="rounded-md border border-slate-800 bg-slate-900/70 p-2 space-y-2">
              <div class="flex items-center justify-between text-xs font-semibold text-slate-200">
                <span>自定义多边形</span>
                <span class="text-[10px] text-slate-500">输入坐标对</span>
              </div>
              <input v-model="customPointsInput" type="text" class="w-full rounded-md bg-slate-800/80 border border-slate-700 px-2 py-1 text-[11px] text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-indigo-500" placeholder="-2,0; 2,0; 0,2.5" @keyup.enter="createCustomComposite" />
              <div class="flex items-start justify-between gap-2">
                <p class="text-[10px] leading-relaxed text-slate-500">以分号分隔点，逗号分隔坐标；至少三个点会自动闭合轮廓。</p>
                <button type="button" class="whitespace-nowrap rounded-md border border-indigo-500/70 bg-indigo-600/80 px-2 py-1 text-[11px] font-semibold text-white hover:bg-indigo-600" @click="createCustomComposite">生成</button>
              </div>
              <div v-if="customError" class="text-[10px] text-rose-300">{{ customError }}</div>
            </div>
          </div>
        </aside>
      </transition>

      <!-- 右侧浮层（桌面） -->
      <transition name="slide-left">
        <aside
          v-if="rightOpen"
          class="hidden md:flex flex-col absolute inset-y-0 right-0 w-80 max-w-xs border-l border-slate-800 bg-slate-900/95 shadow-xl z-40"
        >
          <header class="px-3 py-2 border-b border-slate-800 flex items-center justify-between">
            <span class="font-semibold text-xs tracking-wide uppercase text-slate-400">{{ ui.mode === "basic" ? "属性" : "AI 推理" }}</span>
            <div class="flex items-center gap-2">
              <span class="text-[10px] text-slate-500">{{ ui.mode === "basic" ? "FR7" : "FR8" }}</span>
              <button type="button" class="text-[11px] text-slate-400 hover:text-slate-200" @click="toggleRight()">收起</button>
            </div>
          </header>
          <div class="flex-1 overflow-y-auto">
            <PropertiesPanelBasic v-if="ui.mode === 'basic'" />
            <PropertiesPanelAI v-else />
          </div>
        </aside>
      </transition>

      <!-- 小屏：底部工具栏 -->
      <div class="sm:hidden fixed inset-x-0 bottom-0 border-t border-slate-800 bg-slate-900/95 z-30">
        <GeometryToolSelector orientation="horizontal" />

        <div class="px-3 py-2 grid grid-cols-2 gap-2 text-[11px]">
          <button v-for="tpl in templateOptions" :key="tpl.key" type="button" class="rounded-md border border-slate-700 px-2 py-1 text-slate-200 hover:bg-slate-800/60" @click="createTemplate(tpl.key)">{{ tpl.label }}</button>
        </div>

        <div class="px-3 pb-3 space-y-2">
          <div class="text-[11px] font-semibold text-slate-200">参数化模板</div>
          <select v-model="paramTemplateKey" class="w-full rounded-md bg-slate-800/80 border border-slate-700 px-2 py-1 text-[11px] text-slate-100 focus:outline-none focus:ring-1 focus:ring-indigo-500">
            <option v-for="tpl in templateOptions" :key="tpl.key" :value="tpl.key">{{ tpl.label }}</option>
          </select>
          <div class="grid grid-cols-2 gap-2">
            <label v-for="field in activeParamFields" :key="field.key" class="flex flex-col gap-1 text-[11px] text-slate-200">
              <span>{{ field.label }}</span>
              <input v-model="paramInputs[field.key]" type="number" step="0.1" min="0.1" class="w-full rounded-md bg-slate-800/80 border border-slate-700 px-2 py-1 text-[11px] text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-indigo-500" :placeholder="field.placeholder" />
            </label>
          </div>
          <button type="button" class="w-full rounded-md border border-indigo-500/70 bg-indigo-600/80 px-2 py-1 text-[11px] font-semibold text-white hover:bg-indigo-600" @click="createTemplateWithParams">按参数生成</button>
          <div v-if="paramError" class="text-[10px] text-rose-300">{{ paramError }}</div>
          <p class="text-[10px] leading-relaxed text-slate-500">所有字段需为正数，未填则使用默认值。</p>
        </div>

        <div class="px-3 pb-3 space-y-2">
          <div class="text-[11px] font-semibold text-slate-200">自定义多边形</div>
          <input v-model="customPointsInput" type="text" class="w-full rounded-md bg-slate-800/80 border border-slate-700 px-2 py-1 text-[11px] text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-indigo-500" placeholder="-2,0; 2,0; 0,2.5" @keyup.enter="createCustomComposite" />
          <button type="button" class="w-full rounded-md border border-indigo-500/70 bg-indigo-600/80 px-2 py-1 text-[11px] font-semibold text-white hover:bg-indigo-600" @click="createCustomComposite">生成组合图形</button>
          <div v-if="customError" class="text-[10px] text-rose-300">{{ customError }}</div>
          <p class="text-[10px] leading-relaxed text-slate-500">示例：-2,0; 2,0; 0,2.5; -1,1.5</p>
        </div>
      </div>

      <!-- 小屏：右侧抽屉 -->
      <transition name="slide-right">
        <aside v-if="rightOpen" class="sm:hidden fixed inset-y-0 right-0 w-72 max-w-full bg-slate-900 border-l border-slate-800 z-40">
          <div class="flex flex-col h-full w-full">
            <header class="px-3 py-2 border-b border-slate-800 flex items-center justify-between">
              <span class="font-semibold text-xs tracking-wide uppercase text-slate-400">{{ ui.mode === "basic" ? "属性" : "AI 推理" }}</span>
              <span class="text-[10px] text-slate-500">{{ ui.mode === "basic" ? "FR7" : "FR8" }}</span>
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
import { useViewStore } from "@/stores/view";

const ui = useUiStore();
const geometry = useGeometryStore();
const viewStore = useViewStore();
const selectedId = computed(() => geometry.selectedId);

const leftOpen = ref(false);
const autoCenterOnCreate = ref(true);
const rightOpen = computed(() => (ui.mode === "basic" ? ui.isRightPanelOpen : ui.isAiPanelOpen));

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

const templateLabelMap = templateOptions.reduce<Record<string, string>>((acc, cur) => {
  acc[cur.key] = cur.label;
  return acc;
}, {});

const templateGroups = [
  { key: "triangle", label: "三角形", items: ["right_triangle", "isosceles_triangle", "equilateral_triangle", "triangle_2s1a"] },
  { key: "quadrilateral", label: "四边形", items: ["rectangle", "square", "parallelogram", "trapezoid_isosceles", "trapezoid_right"] },
  { key: "circle_related", label: "圆相关", items: ["circle_chord", "circle_tangent"] },
];

const groupOpen = reactive<Record<string, boolean>>({
  triangle: false,
  quadrilateral: false,
  circle_related: false,
});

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

// 表达式创建点（左侧创建面板使用）
const newX = ref("0");
const newY = ref("0");
const createError = ref<string | null>(null);

onMounted(() => {
  // ✅ 刷新/重开页面：自动恢复 lastOpened 或最新存档
  const res = geometry.loadLastOpenedOrLatest();

  // 不强制提示，避免打扰；你要排查可以临时打开下面日志
  // console.log("[VG] auto-restore:", res);
});

function toggleRight() {
  if (ui.mode === "basic") ui.toggleRightPanel();
  else ui.toggleAiPanel();
}

const selectedLabel = computed(() => {
  const id = selectedId.value;
  if (!id) return "未选中";
  const p = geometry.scene.points[id];
  if (p?.label) return p.label;
  const s = geometry.scene.segments[id];
  if (s?.label) return s.label;
  const c = geometry.scene.circles[id];
  if (c) return c.label ?? id;
  const r = geometry.scene.relations?.[id];
  if (r) return r.relationType ?? "关系";
  const cmp = geometry.scene.composites?.[id];
  if (cmp) return cmp.label ?? (cmp.templateKey ? `组合(${cmp.templateKey})` : id);
  return id;
});

function onDeleteSelected() {
  const id = selectedId.value;
  if (!id) return;
  geometry.deleteElementById(id);
  geometry.clearSelection();
}

function resetCreateForm() {
  newX.value = "0";
  newY.value = "0";
  createError.value = null;
}

function createPoint() {
  createError.value = null;

  const res = geometry.addPointFromInput(newX.value, newY.value);
  if (!res.ok || !res.pointId) {
    createError.value = res.message ?? "创建点失败";
    return;
  }

  geometry.setSelectedId(res.pointId);
  autoCenterScene();
}

function templateLabel(key: TemplateKey) {
  return templateLabelMap[key] ?? key;
}

function autoCenterScene() {
  if (!autoCenterOnCreate.value) return;
  const pts = Object.values(geometry.scene.points ?? {});
  if (!pts.length) return;
  let minX = pts[0].x;
  let maxX = pts[0].x;
  let minY = pts[0].y;
  let maxY = pts[0].y;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  viewStore.setCenter({ x: cx, y: cy });
}

function createTemplate(templateKey: TemplateKey) {
  const res = geometry.createCompositeFromTemplate(templateKey);
  if (res.ok) autoCenterScene();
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
    autoCenterScene();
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
  autoCenterScene();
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
