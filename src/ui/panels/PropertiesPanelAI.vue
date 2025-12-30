<template>
  <div class="h-full p-3 text-slate-200 space-y-3">
    <!-- Header -->
    <div class="flex items-center justify-between">
      <div class="text-sm font-semibold">AI 推理</div>

      <div class="flex items-center gap-2">
        <button class="btn-secondary" :disabled="reasoningLoading" @click="clearResult">
          清空
        </button>
        <button class="btn" :disabled="reasoningLoading" @click="runReasoning">
          {{ reasoningLoading ? "推理中…" : "运行推理" }}
        </button>
      </div>
    </div>

    <div class="rounded border border-amber-700/60 bg-amber-900/10 p-2 text-xs text-amber-100">
      ⚠️ 结果由模型生成，需人工确认。
    </div>

    <!-- Question -->
    <div class="rounded border border-slate-700 bg-slate-900/40 p-2 text-sm space-y-2">
      <div class="text-xs text-slate-400">问题（可选）</div>
      <input
        v-model="question"
        class="w-full rounded border border-slate-700 bg-slate-950/40 px-2 py-1 text-xs text-slate-200 outline-none focus:border-slate-500"
        placeholder="例如：哪些线段可能等长？/ 这图有什么确定关系？"
      />
    </div>

    <!-- 上下文 -->
    <div class="rounded border border-slate-700 bg-slate-900/40 p-2 text-sm">
      <div class="text-xs text-slate-400 mb-1">当前上下文</div>
      <div v-if="selectedId" class="font-mono">选中对象：{{ selectedId }}</div>
      <div v-else class="text-slate-400">未选中对象（仍可对整个场景推理）</div>
    </div>

    <!-- 错误 -->
    <div v-if="aiError" class="rounded border border-rose-700 bg-rose-900/20 p-2 text-xs text-rose-200">
      {{ aiError }}
    </div>

    <!-- 尚未推理 -->
    <div v-if="!aiResult && !reasoningLoading" class="text-sm text-slate-400">
      点击「运行推理」以生成 AI 推理结果
    </div>

    <!-- 推理结果 -->
    <div v-else-if="aiResult" class="space-y-3 text-sm">
      <!-- 推理步骤 -->
      <div class="rounded border border-slate-700 bg-slate-900/40 p-2">
        <div class="text-xs text-slate-400 mb-1">推理步骤</div>
        <ul class="list-disc ml-4 space-y-1">
          <li v-for="(s, i) in aiResult.steps" :key="i">
            {{ s }}
          </li>
        </ul>
      </div>

      <!-- Properties（原来 expressions 的替代） -->
      <div
        v-if="aiResult.properties && aiResult.properties.length > 0"
        class="rounded border border-slate-700 bg-slate-900/40 p-2"
      >
        <div class="text-xs text-slate-400 mb-1">形式化表达 / 性质</div>
        <ul class="list-disc ml-4 font-mono space-y-1">
          <li v-for="(p, i) in aiResult.properties" :key="i">
            {{ p.key }} = {{ p.expr }}
          </li>
        </ul>
      </div>

      <!-- Warnings -->
      <div
        v-if="aiResult.warnings && aiResult.warnings.length > 0"
        class="rounded border border-amber-700 bg-amber-900/10 p-2 text-xs text-amber-200"
      >
        <div class="text-xs text-amber-300 mb-1">提示</div>
        <ul class="list-disc ml-4 space-y-1">
          <li v-for="(w, i) in aiResult.warnings" :key="i">{{ w }}</li>
        </ul>
      </div>

      <!-- 新关系（FR8.4） -->
      <div class="rounded border border-slate-700 bg-slate-900/40 p-2">
        <div class="text-xs text-slate-400 mb-2">AI 建议的新关系（需人工确认）</div>

        <div
          v-if="aiResult.newRelations.length === 0"
          class="text-xs text-slate-500"
        >
          无可应用的新关系
        </div>

        <div v-else class="space-y-2">
          <label
            v-for="rel in aiResult.newRelations"
            :key="rel.id"
            class="flex items-center gap-2 cursor-pointer"
          >
            <input
              type="checkbox"
              :checked="selectedRelIds.has(rel.id)"
              @change="toggleSelected(rel.id, ($event.target as HTMLInputElement).checked)"
            />
            <span class="font-mono">
              {{ formatRelation(rel.type, rel.entities) }}
            </span>
          </label>
        </div>

        <button
          class="btn-secondary mt-2"
          :disabled="selectedRelIds.size === 0"
          @click="applySelectedRelations"
        >
          应用选中关系
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { useGeometryStore } from "@/stores/geometry";
import type { EntityRef, ExportRelation, RelationType } from "@/ai/contracts";

const geometry = useGeometryStore();
const selectedId = computed(() => geometry.selectedId);

const question = ref("");

const reasoningLoading = computed(() => geometry.aiStatus === "pending");
const aiResult = computed(() => geometry.aiResult);
const aiError = computed(() => geometry.aiError);

// 选中的 AI relation（用 rel.id 做 key，避免 index 变化问题）
const selectedRelIds = ref<Set<string>>(new Set());

function clearResult() {
  geometry.clearAIResult();
  selectedRelIds.value.clear();
}

async function runReasoning() {
  selectedRelIds.value.clear();
  await geometry.runAIReasoning(question.value.trim() || undefined);
}

function toggleSelected(id: string, checked: boolean) {
  if (checked) selectedRelIds.value.add(id);
  else selectedRelIds.value.delete(id);
}

function labelOfEntityRef(refStr: EntityRef): string {
  const [kind, id] = refStr.split(":");
  if (kind === "point") return geometry.scene.points[id]?.label ?? id;
  if (kind === "segment") return geometry.scene.segments[id]?.label ?? id;
  if (kind === "circle") return geometry.scene.circles[id]?.label ?? id;
  return id;
}

function formatRelation(type: RelationType, entities: EntityRef[]) {
  const labels = entities.map(labelOfEntityRef).join(", ");
  return `${type} (${labels})`;
}

function applySelectedRelations() {
  if (!aiResult.value) return;

  const picked: ExportRelation[] = aiResult.value.newRelations.filter((r) =>
    selectedRelIds.value.has(r.id)
  );

  if (picked.length > 0) {
    geometry.applyAIRelations(picked);
  }

  selectedRelIds.value.clear();
}
</script>

<style scoped>
.btn {
  @apply text-xs px-2 py-1 rounded border border-slate-600 hover:bg-slate-800/60 disabled:opacity-50;
}
.btn-secondary {
  @apply text-xs px-2 py-1 rounded border border-slate-700 text-slate-300 hover:bg-slate-800/40 disabled:opacity-50;
}
</style>
