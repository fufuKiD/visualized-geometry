<template>
  <div class="h-full p-3 text-slate-200">
    <div class="flex items-center justify-between mb-3">
      <div class="text-sm font-semibold">属性</div>
      <button
        class="text-xs px-2 py-1 rounded border border-slate-600 hover:border-sky-500/70 hover:bg-slate-800/60 disabled:opacity-50"
        :disabled="!selectedId"
        @click="onDelete"
        type="button"
      >
        删除
      </button>
    </div>

    <!-- 未选中提示 -->
    <div v-if="!selectedId" class="text-sm text-slate-400">
      未选中对象（点击画布中的点/线段/圆）
    </div>

    <!-- 创建点（Step2）：始终可用 -->
    <div class="mt-3 rounded border border-slate-700 bg-slate-900/40 p-2 space-y-2">
      <div class="text-sm font-semibold">创建点</div>

      <div class="grid grid-cols-2 gap-2">
        <label class="block">
          <div class="text-[11px] text-slate-400 mb-1">xExpr</div>
          <input
            v-model="newX"
            class="w-full rounded border border-slate-700 bg-slate-950/40 px-2 py-1 text-sm font-mono text-slate-100 outline-none focus:border-sky-500/70"
            placeholder="e.g. 1/2, sqrt(2), pi"
            @keydown.enter.prevent="createPoint"
          />
        </label>

        <label class="block">
          <div class="text-[11px] text-slate-400 mb-1">yExpr</div>
          <input
            v-model="newY"
            class="w-full rounded border border-slate-700 bg-slate-950/40 px-2 py-1 text-sm font-mono text-slate-100 outline-none focus:border-sky-500/70"
            placeholder="e.g. 0, -1, pi/3"
            @keydown.enter.prevent="createPoint"
          />
        </label>
      </div>

      <div class="flex items-center gap-2">
        <button
          class="text-xs px-2 py-1 rounded border border-slate-600 hover:border-sky-500/70 hover:bg-slate-800/60"
          @click="createPoint"
          type="button"
        >
          创建点
        </button>

        <button
          class="text-xs px-2 py-1 rounded border border-slate-700 text-slate-300 hover:bg-slate-800/40"
          @click="resetCreateForm"
          type="button"
        >
          重置
        </button>
      </div>

      <div v-if="createError" class="text-xs text-rose-300">
        {{ createError }}
      </div>
    </div>

    <!-- 选中对象详情 -->
    <div v-if="selectedId" class="mt-3 space-y-3">
      <div class="rounded border border-slate-700 bg-slate-900/40 p-2">
        <div class="text-xs text-slate-400">ID</div>
        <div class="text-sm font-mono">{{ selectedId }}</div>
      </div>

      <!-- 点 -->
      <div
        v-if="kind === 'point'"
        class="rounded border border-slate-700 bg-slate-900/40 p-2 space-y-2"
      >
        <div class="text-sm font-semibold">点 {{ point?.label ?? "" }}</div>

        <div class="text-xs text-slate-400">表达式</div>
        <div class="text-sm font-mono">x: {{ point?.xExpr }}</div>
        <div class="text-sm font-mono">y: {{ point?.yExpr }}</div>

        <div class="text-xs text-slate-400 mt-2">数值</div>
        <div class="text-sm font-mono">x: {{ fmt(point?.x) }}</div>
        <div class="text-sm font-mono">y: {{ fmt(point?.y) }}</div>

        <!-- Step3：编辑点表达式 -->
        <div class="pt-2 mt-2 border-t border-slate-800/70 space-y-2">
          <div class="text-xs text-slate-400">编辑（表达式）</div>

          <div class="grid grid-cols-2 gap-2">
            <label class="block">
              <div class="text-[11px] text-slate-400 mb-1">xExpr</div>
              <input
                v-model="editX"
                class="w-full rounded border border-slate-700 bg-slate-950/40 px-2 py-1 text-sm font-mono text-slate-100 outline-none focus:border-sky-500/70"
                @focus="isEditFocused = true"
                @blur="isEditFocused = false"
                @input="isEditDirty = true"
                @keydown.enter.prevent="applyPointEdit"
              />
            </label>

            <label class="block">
              <div class="text-[11px] text-slate-400 mb-1">yExpr</div>
              <input
                v-model="editY"
                class="w-full rounded border border-slate-700 bg-slate-950/40 px-2 py-1 text-sm font-mono text-slate-100 outline-none focus:border-sky-500/70"
                @focus="isEditFocused = true"
                @blur="isEditFocused = false"
                @input="isEditDirty = true"
                @keydown.enter.prevent="applyPointEdit"
              />
            </label>
          </div>

          <div class="flex items-center gap-2">
            <button
              class="text-xs px-2 py-1 rounded border border-slate-600 hover:border-sky-500/70 hover:bg-slate-800/60"
              type="button"
              @click="applyPointEdit"
            >
              应用
            </button>

            <button
              class="text-xs px-2 py-1 rounded border border-slate-700 text-slate-300 hover:bg-slate-800/40"
              type="button"
              @click="resetPointEdit"
            >
              重置
            </button>
          </div>

          <div v-if="editError" class="text-xs text-rose-300">
            {{ editError }}
          </div>
        </div>
      </div>

      <!-- 线段 -->
      <div
        v-else-if="kind === 'segment'"
        class="rounded border border-slate-700 bg-slate-900/40 p-2 space-y-2"
      >
        <div class="text-sm font-semibold">线段 {{ segment?.label ?? "" }}</div>
        <div class="text-sm text-slate-300">
          端点：{{ pA?.label ?? segment?.startPointId }} → {{ pB?.label ?? segment?.endPointId }}
        </div>
        <div class="text-xs text-slate-400">长度</div>
        <div class="text-sm font-mono">{{ fmt(segLen) }}</div>
        <div class="text-xs text-slate-400">角度（deg）</div>
        <div class="text-sm font-mono">{{ fmt(segAngleDeg) }}</div>
      </div>

      <!-- 圆 -->
      <div
        v-else-if="kind === 'circle'"
        class="rounded border border-slate-700 bg-slate-900/40 p-2 space-y-2"
      >
        <div class="text-sm font-semibold">圆</div>
        <div class="text-sm text-slate-300">
          圆心：{{ cCenter?.label ?? circle?.centerPointId }}
        </div>
        <div class="text-xs text-slate-400">半径</div>
        <div class="text-sm font-mono">{{ fmt(circle?.radius) }}</div>
        <div class="text-xs text-slate-400">周长</div>
        <div class="text-sm font-mono">{{ fmt(circumference) }}</div>
        <div class="text-xs text-slate-400">面积</div>
        <div class="text-sm font-mono">{{ fmt(area) }}</div>
      </div>

      <!-- 关系 -->
      <div
        v-else-if="kind === 'relation'"
        class="rounded border border-slate-700 bg-slate-900/40 p-2 space-y-2"
      >
        <div class="text-sm font-semibold">关系</div>

        <div class="text-xs text-slate-400">类型</div>
        <div class="text-sm font-mono">
          {{ relSymbol(relation?.relationType) }} {{ relName(relation?.relationType) }}
        </div>

        <div class="text-xs text-slate-400 mt-2">参与实体</div>
        <div class="flex flex-wrap gap-2">
          <button
            v-for="eid in (relation?.entityIds ?? [])"
            :key="eid"
            class="text-xs px-2 py-1 rounded border border-slate-700 hover:bg-slate-800/50"
            type="button"
            @click="select(eid)"
          >
            {{ primitiveLabel(eid) }}
          </button>
        </div>
      </div>

      <!-- 组合图形 -->
      <div
        v-else-if="kind === 'composite'"
        class="rounded border border-slate-700 bg-slate-900/40 p-2 space-y-2"
      >
        <div class="text-sm font-semibold">组合图形</div>

        <div class="text-xs text-slate-400">templateKey</div>
        <div class="text-sm font-mono">{{ composite?.templateKey ?? "-" }}</div>

        <div class="text-xs text-slate-400 mt-2">children</div>
        <div class="flex flex-wrap gap-2">
          <button
            v-for="cid in (composite?.children ?? [])"
            :key="cid"
            class="text-xs px-2 py-1 rounded border border-slate-700 hover:bg-slate-800/50"
            type="button"
            @click="select(cid)"
          >
            {{ primitiveLabel(cid) }}
          </button>
        </div>
      </div>

      <div v-else class="text-sm text-slate-400">
        当前选中对象类型暂未支持展示。
      </div>

      <!-- 相关关系（FR7.2：关系列表） -->
      <div class="rounded border border-slate-700 bg-slate-900/40 p-2 space-y-2">
        <div class="text-sm font-semibold">相关关系</div>

        <div v-if="relatedRelations.length === 0" class="text-sm text-slate-400">
          无
        </div>

        <div v-else class="space-y-2">
          <button
            v-for="rel in relatedRelations"
            :key="rel.id"
            class="w-full text-left rounded border border-slate-700 px-2 py-2 hover:bg-slate-800/40"
            type="button"
            @click="select(rel.id)"
          >
            <div class="flex items-center justify-between">
              <div class="text-xs text-slate-400 font-mono">{{ rel.id }}</div>
              <div class="text-xs text-slate-300 font-mono">
                {{ relSymbol(rel.relationType) }} {{ relName(rel.relationType) }}
              </div>
            </div>

            <div class="text-sm text-slate-200 mt-1">
              {{ relationEntitiesText(rel) }}
            </div>
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, watch, ref } from "vue";
import { useGeometryStore } from "@/stores/geometry";

const geometry = useGeometryStore();
const selectedId = computed(() => geometry.selectedId);

const point = computed(() =>
  selectedId.value ? geometry.scene.points[selectedId.value] : undefined
);
const segment = computed(() =>
  selectedId.value ? geometry.scene.segments[selectedId.value] : undefined
);
const circle = computed(() =>
  selectedId.value ? geometry.scene.circles[selectedId.value] : undefined
);
const relation = computed(() =>
  selectedId.value ? geometry.scene.relations[selectedId.value] : undefined
);
const composite = computed(() =>
  selectedId.value ? geometry.scene.composites[selectedId.value] : undefined
);

const kind = computed(() => {
  if (!selectedId.value) return null;
  if (point.value) return "point";
  if (segment.value) return "segment";
  if (circle.value) return "circle";
  if (relation.value) return "relation";
  if (composite.value) return "composite";
  return "unknown";
});

const pA = computed(() =>
  segment.value ? geometry.scene.points[segment.value.startPointId] : undefined
);
const pB = computed(() =>
  segment.value ? geometry.scene.points[segment.value.endPointId] : undefined
);

const segLen = computed(() => {
  if (!pA.value || !pB.value) return NaN;
  return Math.hypot(pB.value.x - pA.value.x, pB.value.y - pA.value.y);
});

const segAngleDeg = computed(() => {
  if (!pA.value || !pB.value) return NaN;
  const rad = Math.atan2(pB.value.y - pA.value.y, pB.value.x - pA.value.x);
  return (rad * 180) / Math.PI;
});

const cCenter = computed(() =>
  circle.value ? geometry.scene.points[circle.value.centerPointId] : undefined
);
const circumference = computed(() =>
  circle.value ? 2 * Math.PI * circle.value.radius : NaN
);
const area = computed(() =>
  circle.value ? Math.PI * circle.value.radius * circle.value.radius : NaN
);

/** FR7.2：相关关系列表 */
const relatedRelations = computed(() => {
  const id = selectedId.value;
  if (!id) return [];
  return Object.values(geometry.scene.relations).filter((r) =>
    r.entityIds.includes(id)
  );
});

/** 外部删除/清空后：选中 id 不存在则自动清理 */
const exists = computed(() => {
  const id = selectedId.value;
  if (!id) return true;
  return Boolean(
    geometry.scene.points[id] ||
      geometry.scene.segments[id] ||
      geometry.scene.circles[id] ||
      geometry.scene.relations[id] ||
      geometry.scene.composites[id]
  );
});

watch(
  exists,
  (ok) => {
    if (!ok) geometry.clearSelection();
  },
  { flush: "post" }
);

/** Step2：创建点表单状态 */
const newX = ref("0");
const newY = ref("0");
const createError = ref<string | null>(null);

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
}

/** Step3：编辑点表单状态 */
const editX = ref("");
const editY = ref("");
const editError = ref<string | null>(null);

// ✅ 关键：避免拖拽时覆盖用户正在输入的内容
const isEditDirty = ref(false);
const isEditFocused = ref(false);

// 选中点变化时：把编辑框同步成当前点表达式
watch(
  () => selectedId.value,
  () => {
    editError.value = null;
    isEditDirty.value = false;
    isEditFocused.value = false;

    if (point.value) {
      editX.value = point.value.xExpr;
      editY.value = point.value.yExpr;
    } else {
      editX.value = "";
      editY.value = "";
    }
  },
  { immediate: true }
);

// ✅ 点表达式变化（拖拽会改 xExpr/yExpr）时，若用户没在编辑，就自动同步输入框
watch(
  () => [point.value?.xExpr, point.value?.yExpr],
  () => {
    if (!point.value) return;
    if (isEditFocused.value || isEditDirty.value) return;

    editX.value = point.value.xExpr;
    editY.value = point.value.yExpr;
  }
);

function resetPointEdit() {
  editError.value = null;
  if (!point.value) return;
  editX.value = point.value.xExpr;
  editY.value = point.value.yExpr;
  isEditDirty.value = false;
}

function applyPointEdit() {
  editError.value = null;
  if (!selectedId.value || !point.value) return;

  const res = geometry.updatePointFromExpr(selectedId.value, editX.value, editY.value);
  if (!res.ok) {
    editError.value = res.message ?? "更新失败";
    return;
  }

  // ✅ 应用成功后，认为表单与模型一致
  isEditDirty.value = false;
}

function fmt(v: number | undefined) {
  if (v === undefined) return "-";
  if (!Number.isFinite(v)) return "-";
  return v.toFixed(3);
}

function select(id: string) {
  geometry.setSelectedId(id);
}

function relSymbol(rt: string | undefined) {
  switch (rt) {
    case "parallel": return "∥";
    case "perpendicular": return "⊥";
    case "equal_length": return "=";
    case "collinear": return "⋯";
    case "concurrent": return "⟂⟂";
    case "concentric": return "◎";
    case "tangent": return "⊙";
    default: return "?";
  }
}

function relName(rt: string | undefined) {
  switch (rt) {
    case "parallel": return "平行";
    case "perpendicular": return "垂直";
    case "equal_length": return "等长";
    case "collinear": return "共线";
    case "concurrent": return "共点";
    case "concentric": return "同心";
    case "tangent": return "相切";
    default: return "未知关系";
  }
}

function primitiveLabel(id: string): string {
  const p = geometry.scene.points[id];
  if (p) return p.label ?? id;

  const s = geometry.scene.segments[id];
  if (s) return s.label ?? id;

  const c = geometry.scene.circles[id];
  if (c) {
    const center = geometry.scene.points[c.centerPointId];
    const centerLabel = center?.label ?? c.centerPointId;
    return c.label ?? `Circle(${centerLabel})`;
  }

  const r = geometry.scene.relations[id];
  if (r) return `${relSymbol(r.relationType)} ${relName(r.relationType)}`;

  const cmp = geometry.scene.composites[id];
  if (cmp) return cmp.label ?? (cmp.templateKey ? `Composite(${cmp.templateKey})` : `Composite(${id})`);

  return id;
}

function relationEntitiesText(rel: { entityIds: string[] }) {
  return rel.entityIds.map(primitiveLabel).join(" , ");
}

function onDelete() {
  if (!selectedId.value) return;
  geometry.deleteElementById(selectedId.value);
  geometry.clearSelection();
}
</script>
