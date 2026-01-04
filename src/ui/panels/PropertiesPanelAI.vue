<template>
  <div class="h-full p-3 text-primary space-y-3">
    <!-- Header -->
    <div class="flex items-center justify-between">
      <div class="text-sm font-semibold">推理面板</div>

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

    <div class="rounded border border-surface bg-surface p-2 text-xs flex flex-wrap gap-3 items-center">
      <span class="text-secondary">当前模式：</span>
      <span
        class="px-2 py-1 rounded"
        :class="{
          'bg-emerald-900/60 border border-emerald-700 text-emerald-100': runtimeInfo.mode === 'api-only',
          'bg-blue-900/60 border border-blue-700 text-blue-100': runtimeInfo.mode === 'api-with-fallback',
          'bg-amber-900/60 border border-amber-700 text-amber-100': runtimeInfo.mode === 'mock-only',
        }"
      >
        {{ modeLabel }}
      </span>

      <span class="text-secondary" v-if="runtimeInfo.endpoint">
        目标：{{ runtimeInfo.endpoint }}
      </span>

      <span class="text-secondary" v-if="runtimeInfo.timeoutMs">
        超时：{{ runtimeInfo.timeoutMs }} ms
      </span>

      <span class="text-secondary" v-if="runtimeInfo.maxRetry">
        重试：{{ runtimeInfo.maxRetry }} 次
      </span>

      <span class="text-secondary" v-if="aiMeta.durationMs !== null">
        最近一次耗时：{{ aiMeta.durationMs }} ms
      </span>
    </div>

    <div class="rounded border border-surface bg-surface p-3 text-xs space-y-2">
      <div class="flex items-center justify-between">
        <div class="text-secondary font-semibold">运行参数（当前会话）</div>
        <button class="btn-secondary" @click="resetToDefaults">恢复默认</button>
      </div>

      <label class="flex items-center gap-2">
        <input type="checkbox" :checked="aiOptions.allowMockFallback" @change="toggleFallback(($event.target as HTMLInputElement).checked)" />
        <span>允许接口失败时回退到 mock</span>
      </label>

      <div class="flex items-center gap-2">
        <span>最大重试次数</span>
        <input
          type="number"
          min="1"
          step="1"
          class="w-20 rounded border border-surface bg-surface px-2 py-1 text-primary"
          :value="aiOptions.maxRetry"
          @input="updateRetry(Number(($event.target as HTMLInputElement).value))"
        />
      </div>
      <div class="text-secondary space-y-1">
        <div>上述配置会保存在浏览器 localStorage（刷新后仍生效）。</div>
        <div>默认值：允许回退 {{ aiOptionsDefaults.allowMockFallback ? "开" : "关" }}，最大重试 {{ aiOptionsDefaults.maxRetry }} 次</div>
      </div>
    </div>

    <!-- Question -->
    <div class="rounded border border-surface bg-surface p-2 text-sm space-y-2">
      <div class="text-xs text-secondary">问题（可选）</div>
      <input
        v-model="question"
        class="w-full rounded border border-surface bg-surface px-2 py-1 text-xs text-primary outline-none focus:border-[var(--accent)] focus:ring-1 focus:ring-[var(--accent)]"
        placeholder="例如：哪些线段可能等长？/ 这图有什么确定关系？"
      />
      <div class="flex flex-wrap gap-2 text-xs">
        <button class="btn-secondary" @click="fillSampleQuestion">填充示例问题</button>
        <button class="btn-secondary" @click="appendSampleScene">追加示例场景</button>
        <span class="text-emerald-200" v-if="sampleSceneMessage">{{ sampleSceneMessage }}</span>
        <span class="text-rose-200" v-else-if="sampleSceneError">{{ sampleSceneError }}</span>
      </div>
    </div>

    <!-- 上下文 -->
    <div class="rounded border border-surface bg-surface p-2 text-sm">
      <div class="text-xs text-secondary mb-1">当前上下文</div>
      <div v-if="selectedId" class="font-mono">选中对象：{{ selectedId }}</div>
      <div v-else class="text-secondary">未选中对象（仍可对整个场景推理）</div>
    </div>

    <!-- 错误 -->
    <div v-if="aiError" class="rounded border border-rose-700 bg-rose-900/20 p-2 text-xs text-rose-200 whitespace-pre-wrap">
      {{ aiError }}
    </div>

    <!-- 尚未推理 -->
    <div v-if="!aiResult && !reasoningLoading" class="text-sm text-secondary">
      点击「运行推理」以生成 AI 推理结果
    </div>

    <!-- 推理结果 -->
    <div v-else-if="aiResult" class="space-y-3 text-sm">
      <!-- 推理步骤 -->
      <div class="rounded border border-surface bg-surface p-2">
        <div class="text-xs text-secondary mb-1">推理步骤</div>
        <ul class="list-disc ml-4 space-y-1">
          <li v-for="(s, i) in aiResult.steps" :key="i">
            {{ s }}
          </li>
        </ul>
      </div>

      <!-- Properties（原来 expressions 的替代） -->
      <div
        v-if="aiResult.properties && aiResult.properties.length > 0"
        class="rounded border border-surface bg-surface p-2"
      >
        <div class="text-xs text-secondary mb-1">形式化表达 / 性质</div>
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
      <div class="rounded border border-surface bg-surface p-2">
        <div class="text-xs text-secondary mb-2">AI 建议的新关系（需人工确认）</div>

        <div
          v-if="aiResult.newRelations.length === 0"
          class="text-xs text-secondary"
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
import { getReasonerRuntimeInfo } from "@/ai/reasoner";
import { validateReasoningResult } from "@/ui/utils/validateReasoningResult";

const geometry = useGeometryStore();
const selectedId = computed(() => geometry.selectedId);

const question = ref("");

const reasoningLoading = computed(() => geometry.aiStatus === "pending");
const aiResult = computed(() => geometry.aiResult);
const aiError = computed(() => geometry.aiError);
const runtimeInfo = computed(() => getReasonerRuntimeInfo());
const aiOptions = computed(() => geometry.aiOptions);
const aiOptionsDefaults = computed(() => geometry.aiOptionsDefaults);
const aiMeta = computed(() => geometry.aiMeta);
const modeLabel = computed(() => {
  if (runtimeInfo.value.mode === "api-only") return "仅真实 API";
  if (runtimeInfo.value.mode === "api-with-fallback") return "API 优先，允许回退";
  return "仅本地 mock";
});

const sampleSceneMessage = ref("");
const sampleSceneError = ref("");

const SAMPLE_QUESTION = "请判断三角形 ABC 的哪些边可能等长或垂直，并给出理由。";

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

function toggleFallback(val: boolean) {
  geometry.setAIOptions({ allowMockFallback: val });
}

function updateRetry(val: number) {
  if (!Number.isFinite(val)) return;
  geometry.setAIOptions({ maxRetry: Math.max(1, Math.floor(val)) });
}

function resetToDefaults() {
  geometry.resetAIOptionsToDefaults();
}

function fillSampleQuestion() {
  question.value = SAMPLE_QUESTION;
}

function appendSampleScene() {
  sampleSceneMessage.value = "";
  sampleSceneError.value = "";
  const res = geometry.appendSampleSceneForAI();
  if (res.ok) {
    sampleSceneMessage.value = res.message ?? "已追加示例场景";
  } else {
    sampleSceneError.value = res.message ?? "追加示例场景失败";
  }
}
</script>

<style scoped>
.btn {
  @apply text-xs px-2 py-1 rounded border;
  border-color: var(--accent);
  background-color: var(--accent);
  color: #ffffff;
  transition: background-color 0.15s ease, border-color 0.15s ease;
}
.btn:hover {
  border-color: var(--accent-strong);
  background-color: var(--accent-strong);
}
.btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.btn-secondary {
  @apply text-xs px-2 py-1 rounded border;
  border-color: var(--border);
  background-color: var(--btn-bg);
  color: var(--text-primary);
  transition: border-color 0.15s ease, background-color 0.15s ease;
}
.btn-secondary:hover {
  border-color: var(--accent);
  background-color: var(--btn-hover);
}
.btn-secondary:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
</style>
