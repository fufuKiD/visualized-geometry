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

    <div class="flex items-center gap-2 mb-2 text-[12px]">
      <button
        type="button"
        class="px-2 py-1 rounded border border-slate-700 hover:bg-slate-800/60"
        :class="activeTab === 'attr' ? 'bg-slate-800/80 text-slate-50' : 'text-slate-300'"
        @click="activeTab = 'attr'"
      >属性</button>
      <button
        type="button"
        class="px-2 py-1 rounded border border-slate-700 hover:bg-slate-800/60"
        :class="activeTab === 'relations' ? 'bg-slate-800/80 text-slate-50' : 'text-slate-300'"
        @click="activeTab = 'relations'"
      >关系</button>
      <button
        type="button"
        class="px-2 py-1 rounded border border-slate-700 hover:bg-slate-800/60"
        :class="activeTab === 'storage' ? 'bg-slate-800/80 text-slate-50' : 'text-slate-300'"
        @click="activeTab = 'storage'"
      >存储</button>
      <button
        type="button"
        class="px-2 py-1 rounded border border-slate-700 hover:bg-slate-800/60"
        :class="activeTab === 'code' ? 'bg-slate-800/80 text-slate-50' : 'text-slate-300'"
        @click="activeTab = 'code'"
      >场景代码</button>
    </div>

    <div v-if="activeTab === 'attr'" class="space-y-3">
      <div v-if="!selectedId" class="text-sm text-slate-400">
        未选中对象（点击画布中的点/线段/圆）；关系请切换“关系”标签查看。
      </div>

      <!-- 选中对象详情（不含关系） -->
      <div v-if="selectedId" class="space-y-3">
        <div class="rounded border border-slate-700 bg-slate-900/40 p-2">
          <div class="text-xs text-slate-400">ID</div>
          <div class="text-sm font-mono">{{ selectedId }}</div>
        </div>

        <div v-if="kind === 'relation'" class="text-sm text-slate-400">
          当前选中的是“关系”，请切换到“关系”标签查看详情。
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

        <!-- ✅ 组合图形（从旧版恢复） -->
        <div
          v-else-if="kind === 'composite'"
          class="space-y-2"
        >
          <div class="rounded border border-slate-700 bg-slate-900/40 p-2 space-y-2">
            <div class="flex items-center justify-between">
              <div class="text-sm font-semibold">组合图形</div>
              <div class="text-[11px] text-slate-400 font-mono">
                {{ composite?.templateKey ?? "custom" }}
              </div>
            </div>

            <div class="grid grid-cols-2 gap-2">
              <div>
                <div class="text-[11px] text-slate-400">周长</div>
                <div class="text-sm font-mono">{{ fmt(compositeProps?.perimeter) }}</div>
              </div>
              <div>
                <div class="text-[11px] text-slate-400">面积</div>
                <div class="text-sm font-mono">{{ fmt(compositeProps?.area) }}</div>
              </div>
            </div>

            <div>
              <div class="flex items-center justify-between text-xs text-slate-400 mb-1">
                <span>边长</span>
                <span class="text-[11px] text-slate-500" v-if="compositeEdgeRows.length">{{ compositeEdgeRows.length }} 条</span>
              </div>
              <div class="space-y-1 max-h-32 overflow-y-auto pr-1">
                <div
                  v-for="edge in compositeEdgeRows"
                  :key="edge.id"
                  class="flex items-center justify-between rounded border border-slate-800/60 bg-slate-950/30 px-2 py-1 text-sm"
                >
                  <div class="min-w-0">
                    <div class="text-slate-100 truncate">{{ edge.label }}</div>
                    <div class="text-[11px] text-slate-400 truncate">{{ edge.endpointLabel }}</div>
                  </div>
                  <div class="font-mono">{{ fmt(edge.length) }}</div>
                </div>
              </div>
            </div>

            <div>
              <div class="flex items-center justify-between text-xs text-slate-400 mb-1">
                <span>内角（顺时针）</span>
                <span class="text-[11px] text-slate-500" v-if="compositeAngles.length">{{ Math.round(compositeAngleSumDeg) }}°</span>
              </div>
              <div class="space-y-1 max-h-32 overflow-y-auto pr-1">
                <div
                  v-for="angle in compositeAngleRows"
                  :key="angle.id"
                  class="flex items-center justify-between rounded border border-slate-800/60 bg-slate-950/30 px-2 py-1 text-sm"
                >
                  <div class="min-w-0">
                    <div class="text-slate-100 truncate">∠{{ angle.vertexLabel }}</div>
                    <div class="text-[11px] text-slate-400 truncate">{{ angle.prevSegLabel }} → {{ angle.nextSegLabel }}</div>
                  </div>
                  <div class="font-mono">{{ fmt(angle.angleDeg) }}</div>
                </div>
              </div>
            </div>
          </div>

          <div class="rounded border border-slate-700 bg-slate-900/40 p-2 space-y-2">
            <div class="flex items-center justify-between">
              <div class="text-sm font-semibold">关键关系</div>
              <div class="text-[11px] text-emerald-300" v-if="compositeKeyRelations.length">deterministic-composite</div>
            </div>

            <div v-if="compositeKeyRelations.length === 0" class="text-sm text-slate-400">无</div>
            <div v-else class="flex flex-wrap gap-2">
              <button
                v-for="rel in compositeKeyRelations"
                :key="rel.id"
                class="text-xs px-2 py-1 rounded border border-slate-700 hover:bg-slate-800/40"
                type="button"
                @click="select(rel.id)"
              >
                <span class="font-mono">{{ relSymbol(rel.relationType) }}</span>
                <span class="ml-1">{{ relName(rel.relationType) }}</span>
              </button>
            </div>
          </div>

          <div class="rounded border border-slate-700 bg-slate-900/40 p-2 space-y-2">
            <div class="flex items-center justify-between">
              <div class="text-sm font-semibold">模板参数 / 组成</div>
              <div class="flex items-center gap-2">
                <button
                  class="text-xs px-2 py-1 rounded border border-slate-600 hover:border-sky-500/70 hover:bg-slate-800/60 disabled:opacity-50"
                  type="button"
                  :disabled="!hasTemplateParams"
                  @click="copyTemplateParams"
                >
                  复制参数
                </button>
                <button
                  class="text-xs px-2 py-1 rounded border border-slate-600 hover:border-sky-500/70 hover:bg-slate-800/60"
                  type="button"
                  :disabled="!composite"
                  @click="copyCompositeJson"
                >
                  导出组合
                </button>
              </div>
            </div>

            <div v-if="hasTemplateParams" class="grid grid-cols-2 gap-2">
              <div
                v-for="item in compositeParams"
                :key="item.key"
                class="rounded border border-slate-700 bg-slate-950/30 px-2 py-1"
              >
                <div class="text-[11px] text-slate-400">{{ item.key }}</div>
                <div class="text-sm font-mono">{{ item.value }}</div>
              </div>
            </div>
            <div v-else class="text-sm text-slate-400">暂无模板参数</div>

            <div class="pt-2 border-t border-slate-800/60 space-y-1">
              <div class="text-xs text-slate-400">children</div>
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
          </div>

          <div v-if="copyHint" class="text-xs text-emerald-300">{{ copyHint }}</div>
        </div>

        <div v-else class="text-sm text-slate-400">
          当前选中对象类型暂未支持展示。
        </div>
      </div>
    </div>

    <div v-else-if="activeTab === 'relations'" class="space-y-3">
      <div v-if="kind === 'relation' && relation" class="rounded border border-slate-700 bg-slate-900/40 p-2 space-y-2">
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

    <div v-else-if="activeTab === 'storage'" class="space-y-3">
      <div class="rounded border border-slate-700 bg-slate-900/40 p-2 space-y-2">
        <div class="flex items-center justify-between">
          <div class="text-sm font-semibold">Saves</div>
          <button
            class="text-xs px-2 py-1 rounded border border-slate-700 text-slate-300 hover:bg-slate-800/40"
            type="button"
            @click="refreshSaves"
          >
            刷新
          </button>
        </div>

        <label class="block">
          <div class="text-[11px] text-slate-400 mb-1">名称</div>
          <input
            v-model="saveName"
            class="w-full rounded border border-slate-700 bg-slate-950/40 px-2 py-1 text-sm text-slate-100 outline-none focus:border-sky-500/70"
            placeholder="Scene name..."
            @keydown.enter.prevent="onSave"
          />
        </label>

        <div class="flex items-center gap-2 flex-wrap">
          <button
            class="text-xs px-2 py-1 rounded border border-slate-600 hover:border-sky-500/70 hover:bg-slate-800/60 disabled:opacity-50"
            type="button"
            @click="onSave"
            :disabled="isSaving"
          >
            保存
          </button>

          <button
            class="text-xs px-2 py-1 rounded border border-slate-700 text-slate-300 hover:bg-slate-800/40"
            type="button"
            @click="onNewScene"
          >
            新建空白
          </button>

          <button
            class="text-xs px-2 py-1 rounded border border-slate-700 text-slate-300 hover:bg-slate-800/40"
            type="button"
            @click="onExportJson"
          >
            导出 JSON
          </button>

          <button
            class="text-xs px-2 py-1 rounded border border-slate-700 text-slate-300 hover:bg-slate-800/40"
            type="button"
            @click="pickImport"
          >
            导入 JSON
          </button>

          <input
            ref="importInputRef"
            type="file"
            accept="application/json,.json"
            class="hidden"
            @change="onImportFile"
          />
        </div>

        <div
          v-if="saveMsg"
          class="text-xs"
          :class="saveMsgOk ? 'text-emerald-300' : 'text-rose-300'"
        >
          {{ saveMsg }}
        </div>

        <div class="pt-2 border-t border-slate-800/70">
          <div v-if="saves.length === 0" class="text-sm text-slate-400">暂无保存</div>

          <div v-else class="space-y-2">
            <div
              v-for="s in saves"
              :key="s.id"
              class="rounded border border-slate-800/70 bg-slate-950/30 px-2 py-2"
            >
              <div class="flex items-center justify-between gap-2">
                <div class="min-w-0">
                  <div class="text-sm text-slate-100 truncate">
                    {{ s.name }}
                    <span
                      v-if="geometry.lastOpenedId === s.id"
                      class="ml-2 text-[10px] text-sky-300"
                      >● 当前</span
                    >
                  </div>
                  <div class="text-[11px] text-slate-400 font-mono truncate">
                    {{ s.id }} · {{ s.updatedAt }}
                  </div>
                </div>

                <div class="flex items-center gap-2 shrink-0">
                  <button
                    class="text-xs px-2 py-1 rounded border border-slate-700 hover:bg-slate-800/50"
                    type="button"
                    @click="onLoad(s.id)"
                  >
                    加载
                  </button>

                  <button
                    class="text-xs px-2 py-1 rounded border border-slate-700 text-rose-200 hover:bg-rose-900/20"
                    type="button"
                    @click="onDeleteSave(s.id)"
                  >
                    删除
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="text-[11px] text-slate-500">
          提示：导入后如果想“刷新还能恢复”，记得点一次“保存”生成存档。
        </div>
      </div>
    </div>

    <div v-else-if="activeTab === 'code'" class="space-y-3">
      <div class="rounded border border-slate-700 bg-slate-900/40 p-2 space-y-2">
        <div class="flex items-center justify-between">
          <div class="text-sm font-semibold">场景代码（只读）</div>
          <button
            class="text-xs px-2 py-1 rounded border border-slate-700 text-slate-300 hover:bg-slate-800/40"
            type="button"
            @click="copySceneJson"
          >
            复制 JSON
          </button>
        </div>
        <div class="text-[10px] text-slate-500">用于查看当前场景的结构化 JSON，便于分享或对照。</div>
        <pre class="text-[11px] leading-relaxed bg-slate-950/40 border border-slate-800 rounded p-2 overflow-auto max-h-64 whitespace-pre-wrap">{{ sceneJson }}</pre>
      </div>
      <div v-if="copyHint" class="text-xs text-emerald-300">{{ copyHint }}</div>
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

      <!-- ✅ 关系（从旧版恢复） -->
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

      <!-- ✅ 组合图形（从旧版恢复） -->
      <div
        v-else-if="kind === 'composite'"
        class="space-y-2"
      >
        <div class="rounded border border-slate-700 bg-slate-900/40 p-2 space-y-2">
          <div class="flex items-center justify-between">
            <div class="text-sm font-semibold">组合图形</div>
            <div class="text-[11px] text-slate-400 font-mono">
              {{ composite?.templateKey ?? "custom" }}
            </div>
          </div>

          <div class="grid grid-cols-2 gap-2">
            <div>
              <div class="text-[11px] text-slate-400">周长</div>
              <div class="text-sm font-mono">{{ fmt(compositeProps?.perimeter) }}</div>
            </div>
            <div>
              <div class="text-[11px] text-slate-400">面积</div>
              <div class="text-sm font-mono">{{ fmt(compositeProps?.area) }}</div>
            </div>
          </div>

          <div>
            <div class="flex items-center justify-between text-xs text-slate-400 mb-1">
              <span>边长</span>
              <span class="text-[11px] text-slate-500" v-if="compositeEdgeRows.length">{{ compositeEdgeRows.length }} 条</span>
            </div>
            <div class="space-y-1 max-h-32 overflow-y-auto pr-1">
              <div
                v-for="edge in compositeEdgeRows"
                :key="edge.id"
                class="flex items-center justify-between rounded border border-slate-800/60 bg-slate-950/30 px-2 py-1 text-sm"
              >
                <div class="min-w-0">
                  <div class="text-slate-100 truncate">{{ edge.label }}</div>
                  <div class="text-[11px] text-slate-400 truncate">{{ edge.endpointLabel }}</div>
                </div>
                <div class="font-mono">{{ fmt(edge.length) }}</div>
              </div>
            </div>
          </div>

          <div>
            <div class="flex items-center justify-between text-xs text-slate-400 mb-1">
              <span>内角（顺时针）</span>
              <span class="text-[11px] text-slate-500" v-if="compositeAngles.length">{{ Math.round(compositeAngleSumDeg) }}°</span>
            </div>
            <div class="space-y-1 max-h-32 overflow-y-auto pr-1">
              <div
                v-for="angle in compositeAngleRows"
                :key="angle.id"
                class="flex items-center justify-between rounded border border-slate-800/60 bg-slate-950/30 px-2 py-1 text-sm"
              >
                <div class="min-w-0">
                  <div class="text-slate-100 truncate">∠{{ angle.vertexLabel }}</div>
                  <div class="text-[11px] text-slate-400 truncate">{{ angle.prevSegLabel }} → {{ angle.nextSegLabel }}</div>
                </div>
                <div class="font-mono">{{ fmt(angle.angleDeg) }}</div>
              </div>
            </div>
          </div>
        </div>

        <div class="rounded border border-slate-700 bg-slate-900/40 p-2 space-y-2">
          <div class="flex items-center justify-between">
            <div class="text-sm font-semibold">关键关系</div>
            <div class="text-[11px] text-emerald-300" v-if="compositeKeyRelations.length">deterministic-composite</div>
          </div>

          <div v-if="compositeKeyRelations.length === 0" class="text-sm text-slate-400">无</div>
          <div v-else class="flex flex-wrap gap-2">
            <button
              v-for="rel in compositeKeyRelations"
              :key="rel.id"
              class="text-xs px-2 py-1 rounded border border-slate-700 hover:bg-slate-800/40"
              type="button"
              @click="select(rel.id)"
            >
              <span class="font-mono">{{ relSymbol(rel.relationType) }}</span>
              <span class="ml-1">{{ relName(rel.relationType) }}</span>
            </button>
          </div>
        </div>

        <div class="rounded border border-slate-700 bg-slate-900/40 p-2 space-y-2">
          <div class="flex items-center justify-between">
            <div class="text-sm font-semibold">模板参数 / 组成</div>
            <div class="flex items-center gap-2">
              <button
                class="text-xs px-2 py-1 rounded border border-slate-600 hover:border-sky-500/70 hover:bg-slate-800/60 disabled:opacity-50"
                type="button"
                :disabled="!hasTemplateParams"
                @click="copyTemplateParams"
              >
                复制参数
              </button>
              <button
                class="text-xs px-2 py-1 rounded border border-slate-600 hover:border-sky-500/70 hover:bg-slate-800/60"
                type="button"
                :disabled="!composite"
                @click="copyCompositeJson"
              >
                导出组合
              </button>
            </div>
          </div>

          <div v-if="hasTemplateParams" class="grid grid-cols-2 gap-2">
            <div
              v-for="item in compositeParams"
              :key="item.key"
              class="rounded border border-slate-700 bg-slate-950/30 px-2 py-1"
            >
              <div class="text-[11px] text-slate-400">{{ item.key }}</div>
              <div class="text-sm font-mono">{{ item.value }}</div>
            </div>
          </div>
          <div v-else class="text-sm text-slate-400">暂无模板参数</div>

          <div class="pt-2 border-t border-slate-800/60 space-y-1">
            <div class="text-xs text-slate-400">children</div>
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
        </div>

        <div v-if="copyHint" class="text-xs text-emerald-300">{{ copyHint }}</div>
      </div>

      <div v-else class="text-sm text-slate-400">
        当前选中对象类型暂未支持展示。
      </div>

      <!-- ✅ 相关关系（FR7.2：从旧版恢复；保留你新功能不动） -->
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
import { computed, watch, ref, onMounted, reactive } from "vue";
import { useGeometryStore } from "@/stores/geometry";
import { computeCompositeProperties } from "@/core/geometry/properties";
import type { SaveIndexEntryV1 } from "@/storage/types";

const geometry = useGeometryStore();
const activeTab = ref<'attr' | 'relations' | 'storage' | 'code'>('attr');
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
  selectedId.value ? geometry.scene.relations?.[selectedId.value] : undefined
);

const composite = computed(() =>
  selectedId.value ? geometry.scene.composites?.[selectedId.value] : undefined
);

const compositeParams = computed(() => {
  const entries = Object.entries(composite.value?.templateParams ?? {}).filter(([, v]) =>
    Number.isFinite(v)
  );
  return entries.map(([key, value]) => ({ key, value }));
});
const hasTemplateParams = computed(() => compositeParams.value.length > 0);

const compositeProps = computed(() => {
  if (!composite.value) return null;
  try {
    return computeCompositeProperties(composite.value, geometry.scene);
  } catch (e) {
    return null;
  }
});

const compositeEdges = computed(() => compositeProps.value?.edges ?? []);
const compositeAngles = computed(() => compositeProps.value?.angles ?? []);
const compositeAngleSumDeg = computed(() =>
  compositeAngles.value.reduce((sum, a) => sum + (a?.angleDeg ?? 0), 0)
);

const compositeEdgeRows = computed(() =>
  compositeEdges.value.map((edge, idx) => {
    const seg = geometry.scene.segments[edge.segmentId];
    const label = seg?.label ?? `e${idx + 1}`;
    const a = geometry.scene.points[edge.startPointId];
    const b = geometry.scene.points[edge.endPointId];
    const endpointLabel = `${a?.label ?? edge.startPointId} - ${b?.label ?? edge.endPointId}`;

    return {
      id: edge.segmentId,
      label,
      endpointLabel,
      length: edge.length,
    };
  })
);

const compositeAngleRows = computed(() =>
  compositeAngles.value.map((angle, idx) => {
    const vertexLabel = geometry.scene.points[angle.vertexPointId]?.label ?? angle.vertexPointId;
    const prevSegLabel = angle.prevSegmentId ? primitiveLabel(angle.prevSegmentId) : "?";
    const nextSegLabel = angle.nextSegmentId ? primitiveLabel(angle.nextSegmentId) : "?";

    return {
      id: `${angle.vertexPointId}-${idx}`,
      vertexLabel,
      prevSegLabel,
      nextSegLabel,
      angleDeg: angle.angleDeg,
    };
  })
);

const compositeKeyRelations = computed(() => {
  if (!composite.value) return [] as any[];
  const cmpId = composite.value.id;
  return Object.values(geometry.scene.relations ?? {}).filter((rel: any) => {
    const source = rel?.source ?? rel?.["source"];
    const matchedComposite = rel?.compositeId === cmpId;
    const sameSegments = (rel?.entityIds ?? []).every((id: string) => composite.value?.children?.includes?.(id));
    return source === "deterministic-composite" && (matchedComposite || sameSegments);
  });
});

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

/** ✅ FR7.2：相关关系列表（从旧版恢复） */
const relatedRelations = computed(() => {
  const id = selectedId.value;
  if (!id) return [];
  return Object.values(geometry.scene.relations ?? {}).filter((r: any) =>
    (r?.entityIds ?? []).includes(id)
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
      geometry.scene.relations?.[id] ||
      geometry.scene.composites?.[id]
  );
});

watch(
  exists,
  (ok) => {
    if (!ok) geometry.clearSelection();
  },
  { flush: "post" }
);

/** FR9 Saves state */
const saveName = ref("");
const saves = ref<SaveIndexEntryV1[]>([]);
const isSaving = ref(false);
const saveMsg = ref<string | null>(null);
const saveMsgOk = ref(true);
const copyHint = ref<string | null>(null);

const sceneJson = computed(() => {
  const res = geometry.exportToJson(true);
  if (res.ok && res.json) return res.json;
  return res.message ?? "";
});

/** 导入 */
const importInputRef = ref<HTMLInputElement | null>(null);

function refreshSaves() {
  saves.value = geometry.listLocalSaves();
}

onMounted(() => {
  refreshSaves();
});

async function onSave() {
  saveMsg.value = null;
  isSaving.value = true;

  try {
    const res = geometry.saveToLocal(saveName.value || undefined);
    saveMsgOk.value = res.ok;
    saveMsg.value = res.ok ? `已保存（${res.id}）` : (res.message ?? "保存失败");
    refreshSaves();
  } finally {
    isSaving.value = false;
  }
}

function onLoad(id: string) {
  saveMsg.value = null;

  const res = geometry.loadFromLocal(id);
  saveMsgOk.value = res.ok;
  saveMsg.value = res.ok ? "已加载" : (res.message ?? "加载失败");
  refreshSaves();
}

function onDeleteSave(id: string) {
  saveMsg.value = null;

  const res = geometry.deleteLocalSave(id);
  saveMsgOk.value = res.ok;
  saveMsg.value = res.ok ? "已删除" : (res.message ?? "删除失败");
  refreshSaves();
}

function onNewScene() {
  geometry.clearAll();
  saveMsgOk.value = true;
  saveMsg.value = "已新建空白场景";
}

/** Step3：编辑点表单状态 */
const editX = ref("");
const editY = ref("");
const editError = ref<string | null>(null);
const isEditDirty = ref(false);
const isEditFocused = ref(false);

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

  isEditDirty.value = false;
}

function fmt(v: number | undefined) {
  if (v === undefined) return "-";
  if (!Number.isFinite(v)) return "-";
  return v.toFixed(3);
}

/** ✅ 旧版功能：点击跳转选中 */
function select(id: string) {
  geometry.setSelectedId(id);
}

function onDelete() {
  if (!selectedId.value) return;
  geometry.deleteElementById(selectedId.value);
  geometry.clearSelection();
}

/** 导出 JSON */
function onExportJson() {
  saveMsg.value = null;

  const res = geometry.exportToJson(true);
  if (!res.ok || !res.json) {
    saveMsgOk.value = false;
    saveMsg.value = res.message ?? "导出失败";
    return;
  }

  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  const filename = `vg-scene-${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}.json`;

  const blob = new Blob([res.json], { type: "application/json" });
  const url = URL.createObjectURL(blob);

  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();

  URL.revokeObjectURL(url);

  saveMsgOk.value = true;
  saveMsg.value = `已导出：${filename}`;
}

/** 导入 JSON */
function pickImport() {
  importInputRef.value?.click();
}

async function onImportFile(evt: Event) {
  const input = evt.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = ""; // 允许重复选择同一个文件

  if (!file) return;

  saveMsg.value = null;

  try {
    const text = await file.text();
    const res = geometry.importFromJson(text);
    saveMsgOk.value = res.ok;
    saveMsg.value = res.ok ? "已导入（建议再点一次保存生成存档）" : (res.message ?? "导入失败");
  } catch (e: any) {
    saveMsgOk.value = false;
    saveMsg.value = e?.message ?? "导入失败";
  }
}

async function safeCopyToClipboard(text: string, okMessage: string) {
  copyHint.value = null;
  if (!(navigator && navigator.clipboard)) {
    copyHint.value = "复制失败：当前环境不支持剪贴板";
    return;
  }

  try {
    await navigator.clipboard.writeText(text);
    copyHint.value = okMessage;
  } catch (e: any) {
    copyHint.value = e?.message ?? "复制失败";
  }
}

async function copyTemplateParams() {
  if (!hasTemplateParams.value || !composite.value) return;
  const json = JSON.stringify(composite.value.templateParams, null, 2);
  await safeCopyToClipboard(json, "已复制模板参数");
}

async function copyCompositeJson() {
  if (!composite.value) return;

  const payload = {
    id: composite.value.id,
    templateKey: composite.value.templateKey ?? null,
    templateParams: composite.value.templateParams ?? null,
    children: composite.value.children,
    properties: compositeProps.value
      ? {
          perimeter: compositeProps.value.perimeter,
          area: compositeProps.value.area,
          edges: compositeProps.value.edges.map((e) => ({ id: e.segmentId, length: e.length })),
          angles: compositeProps.value.angles.map((a) => ({ vertex: a.vertexPointId, angleDeg: a.angleDeg })),
        }
      : undefined,
  };

  const json = JSON.stringify(payload, null, 2);
  await safeCopyToClipboard(json, "已复制组合摘要 JSON");
}

async function copySceneJson() {
  if (!sceneJson.value) {
    copyHint.value = "暂无场景";
    return;
  }
  await safeCopyToClipboard(sceneJson.value, "已复制场景 JSON");
}

/** ✅ 旧版功能：关系符号/名称 + label 拼接（完全沿用你旧版） */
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

  const r = geometry.scene.relations?.[id];
  if (r) return `${relSymbol(r.relationType)} ${relName(r.relationType)}`;

  const cmp = geometry.scene.composites?.[id];
  if (cmp) return cmp.label ?? (cmp.templateKey ? `Composite(${cmp.templateKey})` : `Composite(${id})`);

  return id;
}

function relationEntitiesText(rel: { entityIds: string[] }) {
  return (rel.entityIds ?? []).map(primitiveLabel).join(" , ");
}
</script>
