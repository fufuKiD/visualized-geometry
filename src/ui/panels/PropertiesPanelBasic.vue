<template>
  <div class="h-full p-3 text-slate-200 prop-panel">
    <div class="flex items-center justify-between mb-3">
      <div class="text-sm font-semibold">{{ tabTitle }}</div>
      <button
        class="text-xs px-2 py-1 rounded border border-slate-600 hover:border-sky-500/70 hover:bg-slate-800/60 disabled:opacity-50"
        :disabled="!selectedId"
        @click="onDelete"
        type="button"
      >
        删除
      </button>
    </div>

    <div class="grid grid-cols-4 gap-0.5 mb-3 text-[12px] mode-switch p-1 rounded-full">
      <button
        type="button"
        class="px-2.5 py-1 rounded-full mode-pill w-full text-center whitespace-nowrap"
        :class="activeTab === 'attr' ? 'is-active' : ''"
        @click="activeTab = 'attr'"
      >属性</button>
      <button
        type="button"
        class="px-2.5 py-1 rounded-full mode-pill w-full text-center whitespace-nowrap"
        :class="activeTab === 'relations' ? 'is-active' : ''"
        @click="activeTab = 'relations'"
      >关系</button>
      <button
        type="button"
        class="px-2.5 py-1 rounded-full mode-pill w-full text-center whitespace-nowrap"
        :class="activeTab === 'storage' ? 'is-active' : ''"
        @click="activeTab = 'storage'"
      >存储</button>
      <button
        type="button"
        class="px-2.5 py-1 rounded-full mode-pill w-full text-center whitespace-nowrap"
        :class="activeTab === 'code' ? 'is-active' : ''"
        @click="activeTab = 'code'"
      >场景代码</button>
    </div>

    <div v-if="activeTab === 'attr'" class="space-y-3">
      <div v-if="!selectedId" class="text-sm text-slate-400">
        未选中对象（点击画布中的点/线段/圆）；关系请切换“关系”标签查看。
      </div>

      <!-- 选中对象详情（不含关系） -->
      <div v-if="selectedId" class="space-y-3">
        <div
          v-if="kind === 'relation'"
          class="rounded border border-slate-700 bg-slate-900/40 p-2 text-sm text-slate-300"
        >
          关系详情请切换到「关系」标签查看。
        </div>

        <!-- 点 -->
        <div
          v-else-if="kind === 'point'"
          class="rounded border border-slate-700 bg-slate-900/40 p-2 space-y-2"
        >
          <div class="text-sm font-semibold">点 {{ point?.label ?? "" }}</div>

          <div class="text-xs text-slate-400">名称</div>
          <div class="flex items-center gap-2">
            <input
              v-model="pointName"
              class="w-full rounded border border-slate-700 bg-slate-950/40 px-2 py-1 text-sm text-slate-100 outline-none focus:border-sky-500/70"
              @focus="isNameFocused = true"
              @blur="isNameFocused = false"
              @keydown.enter.prevent="applyPointRename"
            />
            <button
              class="text-xs px-2 py-1 rounded border border-slate-600 hover:border-sky-500/70 hover:bg-slate-800/60"
              type="button"
              @click="applyPointRename"
            >
              改名
            </button>
          </div>
          <div v-if="pointNameError" class="text-xs text-rose-300">{{ pointNameError }}</div>

          <div class="text-xs text-slate-400">表达式</div>
          <div class="text-sm font-mono">x: {{ point?.xExpr }}</div>
          <div class="text-sm font-mono">y: {{ point?.yExpr }}</div>

          <div class="text-xs text-slate-400 mt-2">数值</div>
          <div class="text-sm font-mono">x: {{ fmt(point?.x) }}</div>
          <div class="text-sm font-mono">y: {{ fmt(point?.y) }}</div>

          <div v-if="canCreateAngleBisector" class="pt-2 mt-2 border-t border-slate-800/70 space-y-2">
            <div class="flex items-center justify-between text-xs text-slate-400">
              <span>辅助线</span>
              <span class="text-[10px] text-slate-500">取相邻两线段</span>
            </div>
            <button
              type="button"
              class="w-full px-2 py-1 rounded border border-slate-600 hover:border-sky-500/70 hover:bg-slate-800/60 text-[12px]"
              @click="createAngleBisector"
            >角平分线</button>
          </div>

          <!-- Step3：编辑点表达式 -->
          <div class="pt-2 mt-2 border-t border-slate-800/70 space-y-2">
            <div class="text-xs text-slate-400">编辑（表达式）</div>

            <div class="grid grid-cols-2 gap-2">
              <label class="block">
                <div class="text-[11px] text-slate-400 mb-1">x</div>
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
                <div class="text-[11px] text-slate-400 mb-1">y</div>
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

          <div class="pt-2 mt-2 border-t border-slate-800/70 space-y-3">
            <div class="flex items-center justify-between text-xs text-slate-400">
              <span>辅助线</span>
              <span class="text-[10px] text-slate-500">生成线段并选中</span>
            </div>

            <div class="space-y-2">
              <div class="grid grid-cols-3 gap-2 text-[11px]">
                <label class="flex flex-col gap-1">
                  <span class="text-[10px] text-slate-500">线型</span>
                  <select v-model="auxOptions.style" class="w-full rounded border border-slate-700 bg-slate-900/70 px-2 py-1">
                    <option value="solid">实线</option>
                    <option value="dashed">虚线</option>
                  </select>
                </label>
                <label class="flex flex-col gap-1">
                  <span class="text-[10px] text-slate-500">形态</span>
                  <select v-model="auxOptions.mode" class="w-full rounded border border-slate-700 bg-slate-900/70 px-2 py-1">
                    <option value="segment">线段</option>
                    <option value="ray">射线</option>
                    <option value="line">直线</option>
                  </select>
                </label>
                <label class="flex flex-col gap-1">
                  <span class="text-[10px] text-slate-500">长度倍数</span>
                  <input v-model.number="auxOptions.spanFactor" type="number" min="0.1" step="0.25" class="w-full rounded border border-slate-700 bg-slate-900/70 px-2 py-1" />
                </label>
              </div>

              <div class="text-[10px] text-slate-500">常用</div>
              <div class="grid grid-cols-2 gap-2 text-[12px]">
                <button
                  type="button"
                  class="w-full px-2 py-1 rounded border border-slate-600 hover:border-sky-500/70 hover:bg-slate-800/60"
                  @click="createMidpoint"
                >生成中点</button>
                <button
                  type="button"
                  class="w-full px-2 py-1 rounded border border-slate-600 hover:border-sky-500/70 hover:bg-slate-800/60"
                  @click="createPerpendicularBisector"
                >中垂线</button>
                <button
                  type="button"
                  class="w-full px-2 py-1 rounded border border-slate-600 hover:border-sky-500/70 hover:bg-slate-800/60"
                  @click="createExtendedLine('forward')"
                >向{{ pB?.label ?? '终点' }}侧延长</button>
                <button
                  type="button"
                  class="w-full px-2 py-1 rounded border border-slate-600 hover:border-sky-500/70 hover:bg-slate-800/60"
                  @click="createExtendedLine('backward')"
                >向{{ pA?.label ?? '起点' }}侧延长</button>
              </div>
            </div>

            <div class="space-y-1 pt-1 border-t border-slate-800/60">
              <div class="text-[10px] text-slate-500">过点垂线</div>
              <div v-if="pointsOnSegment.length" class="flex flex-wrap gap-2">
                <button
                  v-for="pt in pointsOnSegment"
                  :key="pt.id"
                  type="button"
                  class="px-2 py-1 text-[12px] rounded border border-slate-600 hover:border-sky-500/70 hover:bg-slate-800/60"
                  @click="createPerpendicularAt(pt.id)"
                >{{ pt.label }}</button>
              </div>
              <div v-else class="text-[11px] text-slate-500">暂无在线段上的点，可先生成中点再作垂线。</div>
            </div>
          </div>
        </div>

        <!-- 圆 -->
        <div
          v-else-if="kind === 'circle'"
          class="rounded border border-slate-700 bg-slate-900/40 p-2 space-y-2"
        >
          <div class="text-sm font-semibold">圆 {{ circleHeading }}</div>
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
            <div class="text-sm font-semibold truncate">{{ compositeDisplayName }}</div>
            <div v-if="compositeMetaLine" class="text-[11px] text-slate-400">{{ compositeMetaLine }}</div>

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

      <!-- 属性页不再重复展示关系列表，关系请切换「关系」标签 -->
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
              <div class="text-xs text-slate-300 font-mono flex items-center gap-1">
                <span>{{ relSymbol(rel.relationType) }}</span>
                <span>{{ relName(rel.relationType) }}</span>
              </div>
            </div>

            <div class="text-sm text-slate-200 mt-1">
              {{ relationEntitiesText(rel) }}
            </div>
          </button>
        </div>
      </div>

      <div v-if="auxError" class="text-xs text-amber-300">{{ auxError }}</div>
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

        <div v-if="isCloudLoading" class="text-[11px] text-sky-300">云列表加载中…</div>

        <div v-if="!auth.loggedIn" class="text-[11px] text-amber-300 bg-amber-500/10 border border-amber-500/30 px-2 py-1 rounded">
          云存储需登录，请先使用右上角的登录入口。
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
            class="text-xs px-2 py-1 rounded border border-slate-600 hover:border-sky-500/70 hover:bg-slate-800/60"
            type="button"
            @click="onCloudSave"
            :disabled="!auth.loggedIn"
          >云保存（需登录）</button>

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

          <button
            class="text-xs px-2 py-1 rounded border border-slate-700 text-slate-300 hover:bg-slate-800/40"
            type="button"
            @click="onCloudLoad"
          >云加载（需登录）</button>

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
                  <div class="flex items-center gap-2 text-sm text-slate-100 truncate">
                    <span class="truncate">{{ s.name }}</span>
                    <span
                      class="px-1 rounded border text-[10px]"
                      :class="s.source === 'cloud'
                        ? 'border-emerald-500/50 text-emerald-200 bg-emerald-500/10'
                        : 'border-slate-600 text-slate-200 bg-slate-700/30'"
                    >{{ s.source === 'cloud' ? '云' : '本地' }}</span>
                    <span
                      v-if="geometry.lastOpenedId === s.id"
                      class="text-[10px] text-sky-300"
                      >● 当前</span
                    >
                  </div>
                  <div class="text-[11px] text-slate-400 font-mono flex flex-wrap items-center gap-2 truncate">
                    <span class="truncate">{{ s.id }}</span>
                    <span>|</span>
                    <span class="truncate">{{ s.updatedAt }}</span>
                    <span v-if="s.size !== undefined" class="truncate">{{ formatSize(s.size) }}</span>
                    <span v-if="s.version !== undefined" class="truncate">v{{ s.version }}</span>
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
        <div class="flex flex-col gap-2">
          <div class="text-sm font-semibold">场景代码（只读）</div>
          <div class="flex items-center justify-between gap-2 flex-wrap">
            <div class="flex items-center gap-2 text-[11px]">
              <button
                v-for="tab in codeTabs"
                :key="tab.key"
                type="button"
                class="px-3 py-1 rounded-full border transition"
                :class="codeTab === tab.key
                  ? 'bg-sky-500 text-white border-sky-500 shadow-sm'
                  : 'bg-slate-900/60 text-slate-200 border-slate-600 hover:border-slate-400 hover:bg-slate-800/70'"
                @click="codeTab = tab.key"
              >
                {{ tab.label }}
              </button>
            </div>
            <button
              class="text-xs px-3 py-1 rounded border border-slate-600 text-slate-100 hover:border-sky-500/70 hover:bg-slate-800/60"
              type="button"
              @click="copySceneCode"
            >
              复制当前
            </button>
          </div>
        </div>
        <div class="text-[10px] text-slate-500">{{ codeTabDesc }}</div>
        <pre class="text-[11px] leading-relaxed bg-slate-950/40 border border-slate-800 rounded p-2 overflow-auto max-h-64 whitespace-pre-wrap">{{ sceneCode }}</pre>
      </div>
      <div v-if="copyHint" class="text-xs text-emerald-300">{{ copyHint }}</div>
    </div>

  </div>
</template>

<script setup lang="ts">
import { computed, watch, ref, onMounted, reactive, inject } from "vue";
import { useGeometryStore, templateLabel } from "@/stores/geometry";
import { useAuthStore } from "@/stores/auth";
import { computeCompositeProperties } from "@/core/geometry/properties";
import type { Segment, SegmentStyle, SegmentDrawMode } from "@/core/geometry/types";
import type { SaveIndexEntryV1 } from "@/storage/types";
import { CLEAR_SCENE_KEY, type ClearSceneHandler } from "@/ui/composables/useClearScene";
import { loadUserPrefs, saveUserPrefs } from "@/storage/userPrefs";
import {
  createSaveApi,
  listSavesApi,
  getSaveApi,
  deleteSaveApi,
  makeIdempotencyKey,
  measureUtf8Bytes,
  MAX_SCENE_BYTES,
  type ApiError,
} from "@/api/backend";
import { exportSceneV1 } from "@/ai/exportScene";

const geometry = useGeometryStore();
const auth = useAuthStore();
const clearSceneHandler = inject<ClearSceneHandler | null>(CLEAR_SCENE_KEY, null);
const activeTab = ref<'attr' | 'relations' | 'storage' | 'code'>('attr');
const codeTabs = [
  { key: 'json', label: 'JSON', desc: '结构化场景快照，便于导入/对照/分享。' },
  { key: 'dsl', label: '文本', desc: '可读性好的点/线/圆/关系清单，便于口述或贴到文档。' },
  { key: 'html', label: 'HTML', desc: '嵌入网页的最小片段，内含数据脚本标签。' },
] as const;
type CodeTabKey = typeof codeTabs[number]['key'];
const codeTab = ref<CodeTabKey>('json');
const tabTitle = computed(() => {
  switch (activeTab.value) {
    case 'relations':
      return '关系';
    case 'storage':
      return '存储';
    case 'code':
      return '场景代码';
    case 'attr':
    default:
      return '属性';
  }
});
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

const compositeTemplateLabel = computed(() => templateLabel(composite.value?.templateKey) ?? null);

const isCustomPolygonTemplate = computed(() => composite.value?.templateKey === "custom_polygon");
const compositeRawLabel = computed(() => composite.value?.label?.trim() ?? "");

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

const compositeVertexLabels = computed(() => {
  const ids = compositeProps.value?.vertexPointIds ?? [];
  return ids
    .map((pid) => geometry.scene.points[pid]?.label)
    .filter((v): v is string => Boolean(v && v.trim()));
});

const compositeVertexPath = computed(() => {
  if (!compositeVertexLabels.value.length) return null;
  return compositeVertexLabels.value.join("");
});

function polygonCountToCn(n: number): string {
  const map: Record<number, string> = {
    3: "三",
    4: "四",
    5: "五",
    6: "六",
    7: "七",
    8: "八",
    9: "九",
    10: "十",
    11: "十一",
    12: "十二",
  };
  return map[n] ?? `${n}`;
}

const compositeInferredTypeLabel = computed(() => {
  const count = compositeProps.value?.vertexPointIds.length ?? 0;
  if (count === 3) return "三角形";
  if (count === 4) return "四边形";
  if (count >= 5) return `${polygonCountToCn(count)}边形`;
  return "组合图形";
});

const compositeTypeLabel = computed(() => {
  if (!isCustomPolygonTemplate.value && compositeTemplateLabel.value) return compositeTemplateLabel.value;
  return compositeInferredTypeLabel.value;
});

const compositeDisplayName = computed(() => {
  const base = compositeRawLabel.value;
  const genericLabels = ["组合图形", compositeTemplateLabel.value ?? "", "自定义多边形"]
    .filter(Boolean);
  const isGeneric = !base || genericLabels.includes(base);
  const chosen = isGeneric ? compositeTypeLabel.value : base;
  if (compositeVertexPath.value) return `${chosen} ${compositeVertexPath.value}`;
  return chosen;
});

const compositeMetaLine = computed(() => {
  const count = compositeProps.value?.vertexPointIds.length ?? 0;
  if (!isCustomPolygonTemplate.value && compositeTemplateLabel.value) return `模板：${compositeTemplateLabel.value}`;
  if (count >= 3) return `类型：${compositeInferredTypeLabel.value}`;
  return null;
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

const pointsOnSegment = computed(() => {
  if (!segment.value || !pA.value || !pB.value) return [] as { id: string; label: string; t: number }[];

  const dx = pB.value.x - pA.value.x;
  const dy = pB.value.y - pA.value.y;
  const len2 = dx * dx + dy * dy;
  if (len2 < 1e-9) return [];

  const eps = 1e-6;
  const len = Math.sqrt(len2);

  const pts = Object.values(geometry.scene.points ?? {});
  const res: { id: string; label: string; t: number }[] = [];

  for (const pt of pts) {
    const vx = pt.x - pA.value.x;
    const vy = pt.y - pA.value.y;
    const cross = Math.abs(vx * dy - vy * dx);
    if (cross > eps * len) continue;

    const dot = vx * dx + vy * dy;
    if (dot < -eps || dot > len2 + eps) continue;

    const label = pt.label ?? pt.id;
    res.push({ id: pt.id, label, t: dot / len2 });
  }

  return res.sort((a, b) => a.t - b.t);
});

const segLen = computed(() => {
  if (!pA.value || !pB.value) return NaN;
  return Math.hypot(pB.value.x - pA.value.x, pB.value.y - pA.value.y);
});

const segAngleDeg = computed(() => {
  if (!pA.value || !pB.value) return NaN;
  const rad = Math.atan2(pB.value.y - pA.value.y, pB.value.x - pA.value.x);
  return (rad * 180) / Math.PI;
});

const incidentSegments = computed<Segment[]>(() => {
  const pid = point.value?.id;
  if (!pid) return [] as Segment[];
  return Object.values(geometry.scene.segments).filter(
    (s) => s.startPointId === pid || s.endPointId === pid
  ) as Segment[];
});

const canCreateAngleBisector = computed(() => incidentSegments.value.length >= 2);

const cCenter = computed(() =>
  circle.value ? geometry.scene.points[circle.value.centerPointId] : undefined
);
const circleHeading = computed(() => {
  const c = circle.value;
  if (!c) return "";
  const centerLabel = geometry.scene.points[c.centerPointId]?.label;
  return c.label ?? centerLabel ?? c.id;
});
const userPrefs = loadUserPrefs();

const auxOptions = reactive({
  style: (userPrefs.auxOptions?.style ?? "solid") as SegmentStyle,
  mode: (userPrefs.auxOptions?.mode ?? "segment") as SegmentDrawMode,
  spanFactor: userPrefs.auxOptions?.spanFactor ?? 1,
});

watch(
  () => ({
    style: auxOptions.style,
    mode: auxOptions.mode,
    spanFactor: auxOptions.spanFactor,
  }),
  (val) => {
    saveUserPrefs({ auxOptions: { ...val } });
  },
  { deep: true }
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

watch(
  () => auth.loggedIn,
  () => {
    refreshSaves();
  }
);

/** FR9 Saves state */
const saveName = ref("");
type SaveEntry = SaveIndexEntryV1 & { source: "local" | "cloud"; version?: number; size?: number };
const saves = ref<SaveEntry[]>([]);
const isCloudLoading = ref(false);
const isSaving = ref(false);
const saveMsg = ref<string | null>(null);
const saveMsgOk = ref(true);
const copyHint = ref<string | null>(null);
const codeTabDesc = computed(() => codeTabs.find((t) => t.key === codeTab.value)?.desc ?? "");

function renderApiError(err: ApiError): string {
  const retry = err.retryAfterMs;
  switch (err.code) {
    case "RATE_LIMITED":
    case "HTTP_429":
      return retry ? `触发限流，${Math.ceil(retry / 1000)} 秒后再试` : "触发限流，请稍后再试";
    case "PAYLOAD_TOO_LARGE":
    case "HTTP_413":
      return "场景超出大小限制，请精简后再试";
    case "IDEMPOTENT_MISMATCH":
    case "VERSION_CONFLICT":
    case "HTTP_409":
      return "请求冲突，请稍后重试或更换 Idempotency-Key";
    case "AUTH_INVALID":
    case "AUTH_EXPIRED":
    case "HTTP_401":
      return "登录失效，请重新登录";
    default:
      return err.message || "请求失败，请稍后再试";
  }
}

const sceneJson = computed(() => {
  const res = geometry.exportToJson(true);
  if (res.ok && res.json) return res.json;
  return res.message ?? "";
});

function formatSize(bytes?: number): string {
  if (bytes === undefined || bytes === null || Number.isNaN(bytes)) return "";
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${bytes} B`;
}

const sceneDsl = computed(() => {
  const parts: string[] = [];
  const fmtNum = (n: number) => Number.isFinite(n) ? Number(n.toFixed(3)) : n;

  const points = Object.values(geometry.scene.points);
  parts.push(`# Points (${points.length})`);
  for (const p of points) {
    parts.push(`${p.label ?? p.id}: (${fmtNum(p.x)}, ${fmtNum(p.y)})`);
  }

  const segments = Object.values(geometry.scene.segments);
  parts.push(`\n# Segments (${segments.length})`);
  for (const s of segments) {
    const a = geometry.scene.points[s.startPointId]?.label ?? s.startPointId;
    const b = geometry.scene.points[s.endPointId]?.label ?? s.endPointId;
    const label = s.label ?? `${a}${b}`;
    parts.push(`${label}: ${a} - ${b}`);
  }

  const circles = Object.values(geometry.scene.circles);
  parts.push(`\n# Circles (${circles.length})`);
  for (const c of circles) {
    const center = geometry.scene.points[c.centerPointId]?.label ?? c.centerPointId;
    parts.push(`${c.label ?? center}: center=${center}, r=${fmtNum(c.radius)}`);
  }

  const relations = Object.values(geometry.scene.relations ?? {});
  parts.push(`\n# Relations (${relations.length})`);
  for (const r of relations) {
    const names = (r.entityIds ?? []).map((id) => primitiveLabel(id)).join(', ');
    parts.push(`${relSymbol(r.relationType)} ${relName(r.relationType)}: ${names}`);
  }

  return parts.join('\n');
});

const sceneHtml = computed(() => {
  const json = sceneJson.value || '{}';
  return [
    "<!-- 将数据 embed 在页面，便于外部脚本读取并渲染 -->",
    '<div id="vg-canvas"></div>',
    '<script type="application/json" id="vg-scene-data">',
    json,
    '<\\/script>',
    "<!-- 这里可以挂接你的渲染脚本，读取上面的 JSON 后自行绘制 -->",
  ].join('\n');
});

const sceneCode = computed(() => {
  if (codeTab.value === 'dsl') return sceneDsl.value;
  if (codeTab.value === 'html') return sceneHtml.value;
  return sceneJson.value;
});

/** 导入 */
const importInputRef = ref<HTMLInputElement | null>(null);

const CLIENT_ID_KEY = "vg:client_id";
function ensureClientId(): string {
  try {
    const cached = localStorage.getItem(CLIENT_ID_KEY);
    if (cached) return cached;
    const g = globalThis as any;
    const generated = g?.crypto?.randomUUID ? g.crypto.randomUUID() : `cid_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    localStorage.setItem(CLIENT_ID_KEY, generated);
    return generated;
  } catch {
    return `cid_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  }
}

async function refreshSaves() {
  if (auth.loggedIn) {
    isCloudLoading.value = true;
    try {
      const res = await listSavesApi();
      if (!res.ok) {
        saveMsgOk.value = false;
        saveMsg.value = renderApiError(res);
        return;
      }
      saves.value = (res.data.items ?? []).map((item) => {
        const updatedAt = typeof item.updatedAt === "string" ? item.updatedAt : new Date(item.updatedAt as any).toISOString();
        return {
          id: item.id,
          name: item.name,
          createdAt: updatedAt,
          updatedAt,
          source: "cloud" as const,
          version: item.version,
          size: item.size,
        } satisfies SaveEntry;
      });
    } finally {
      isCloudLoading.value = false;
    }
  } else {
    saves.value = geometry.listLocalSaves().map((s) => ({ ...s, source: "local" as const } satisfies SaveEntry));
  }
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

async function onLoad(id: string) {
  saveMsg.value = null;

  const target = saves.value.find((s) => s.id === id);

  if (auth.loggedIn && target?.source === "cloud") {
    const res = await getSaveApi(id);
    if (!res.ok) {
      saveMsgOk.value = false;
      saveMsg.value = renderApiError(res);
      return;
    }
    const loadRes = geometry.loadFromExportedScene(res.data.sceneJson);
    saveMsgOk.value = loadRes.ok;
    saveMsg.value = loadRes.ok ? "已从云加载" : loadRes.message ?? "云加载失败";
    return;
  }

  const res = geometry.loadFromLocal(id);
  saveMsgOk.value = res.ok;
  saveMsg.value = res.ok ? "已加载" : (res.message ?? "加载失败");
  refreshSaves();
}

function ensureLoginForCloud(): boolean {
  if (auth.loggedIn) return true;
  saveMsgOk.value = false;
  saveMsg.value = "请先登录以使用云存储";
  return false;
}

async function onCloudSave() {
  saveMsg.value = null;
  if (!ensureLoginForCloud()) return;
  isSaving.value = true;
  try {
    const exported = exportSceneV1(geometry.scene);
    const jsonText = JSON.stringify(exported);
    const bytes = measureUtf8Bytes(jsonText);
    if (bytes > MAX_SCENE_BYTES) {
      saveMsgOk.value = false;
      saveMsg.value = "场景超过 1MB 限制，请精简后再试";
      return;
    }

    const body = {
      name: saveName.value.trim() || "未命名场景",
      sceneJson: exported,
      version: geometry.sceneRevision,
      clientId: ensureClientId(),
    } as const;

    const res = await createSaveApi(body, makeIdempotencyKey());
    saveMsgOk.value = res.ok;
    saveMsg.value = res.ok ? "已云保存" : renderApiError(res);
    if (res.ok) await refreshSaves();
  } finally {
    isSaving.value = false;
  }
}

async function onCloudLoad() {
  saveMsg.value = null;
  if (!ensureLoginForCloud()) return;
  await refreshSaves();
  saveMsgOk.value = true;
  saveMsg.value = "已刷新云存档列表";
}

function onDeleteSave(id: string) {
  saveMsg.value = null;

  const target = saves.value.find((s) => s.id === id);

  if (auth.loggedIn && target?.source === "cloud") {
    (async () => {
      const res = await deleteSaveApi(id, makeIdempotencyKey());
      saveMsgOk.value = res.ok;
      saveMsg.value = res.ok ? "已删除云存档" : renderApiError(res);
      refreshSaves();
    })();
    return;
  }

  const res = geometry.deleteLocalSave(id);
  saveMsgOk.value = res.ok;
  saveMsg.value = res.ok ? "已删除" : (res.message ?? "删除失败");
  refreshSaves();
}

async function onNewScene() {
  saveMsg.value = null;

  if (clearSceneHandler) {
    const ok = await clearSceneHandler();
    if (!ok) return;
  } else {
    geometry.clearAll();
  }

  saveMsgOk.value = true;
  saveMsg.value = "已新建空白场景";
}

const pointName = ref("");
const pointNameError = ref<string | null>(null);
const isNameFocused = ref(false);

watch(
  () => selectedId.value,
  () => {
    pointNameError.value = null;
    pointName.value = point.value?.label ?? "";
  },
  { immediate: true }
);

watch(
  () => point.value?.label,
  (label) => {
    if (isNameFocused.value) return;
    pointName.value = label ?? "";
  }
);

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

function applyPointRename() {
  pointNameError.value = null;
  if (!selectedId.value || !point.value) return;

  const res = geometry.renamePoint(selectedId.value, pointName.value);
  if (!res.ok) {
    pointNameError.value = res.message ?? "重命名失败";
    return;
  }

  pointName.value = geometry.scene.points[selectedId.value]?.label ?? pointName.value.trim();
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

type XY = { x: number; y: number };
const auxError = ref<string | null>(null);

function auxSpanFactor() {
  const f = Number(auxOptions.spanFactor);
  if (!Number.isFinite(f) || f <= 0) return 1;
  return f;
}

watch(
  () => selectedId.value,
  () => {
    auxError.value = null;
  }
);

function createAuxSegment(a: XY, b: XY, opts?: { startId?: string; endId?: string; errorHint?: string; }) {
  auxError.value = null;

  let aId = opts?.startId ?? null;
  let bId = opts?.endId ?? null;
  const owned: string[] = [];

  if (!aId) {
    const resA = geometry.addPointAtWorldPosition(a.x, a.y);
    if (!resA.ok || !resA.pointId) {
      auxError.value = opts?.errorHint ?? "辅助线起点创建失败";
      return;
    }
    aId = resA.pointId;
    owned.push(aId);
  }

  if (!bId) {
    const resB = geometry.addPointAtWorldPosition(b.x, b.y);
    if (!resB.ok || !resB.pointId) {
      auxError.value = opts?.errorHint ?? "辅助线终点创建失败";
      return;
    }
    bId = resB.pointId;
    owned.push(bId);
  }

  const segRes = geometry.addSegmentBetweenPoints(aId, bId, {
    ownedPointIds: owned,
    style: auxOptions.style,
    drawMode: auxOptions.mode,
    spanFactor: auxSpanFactor(),
    source: "aux",
  });
  if (!segRes.ok || !segRes.segmentId) {
    auxError.value = opts?.errorHint ?? "辅助线生成失败";
    return;
  }

  geometry.setSelectedId(segRes.segmentId);
}

function createPerpendicularBisector() {
  auxError.value = null;
  if (!pA.value || !pB.value) {
    auxError.value = "请先选中线段";
    return;
  }

  const factor = auxSpanFactor();

  const dx = pB.value.x - pA.value.x;
  const dy = pB.value.y - pA.value.y;
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) {
    auxError.value = "线段长度过小，无法生成中垂线";
    return;
  }

  const mid: XY = { x: (pA.value.x + pB.value.x) / 2, y: (pA.value.y + pB.value.y) / 2 };
  const nx = -dy / len;
  const ny = dx / len;
  const span = Math.max(len * factor, 4 * factor);
  const half = span / 2;

  const a: XY = { x: mid.x - nx * half, y: mid.y - ny * half };
  const b: XY = { x: mid.x + nx * half, y: mid.y + ny * half };

  createAuxSegment(a, b, { errorHint: "中垂线生成失败" });
}

function createExtendedLine(dir: "forward" | "backward") {
  auxError.value = null;
  if (!pA.value || !pB.value) {
    auxError.value = "请先选中线段";
    return;
  }

  const factor = auxSpanFactor();

  const dx = pB.value.x - pA.value.x;
  const dy = pB.value.y - pA.value.y;
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) {
    auxError.value = "线段长度过小，无法延长";
    return;
  }

  const ux = dx / len;
  const uy = dy / len;
  const extra = Math.max(len * 0.5 * factor, 2 * factor);

  if (dir === "forward") {
    const end: XY = { x: pB.value.x + ux * extra, y: pB.value.y + uy * extra };
    createAuxSegment({ x: pA.value.x, y: pA.value.y }, end, {
      startId: pA.value.id,
      errorHint: "延长线生成失败",
    });
  } else {
    const start: XY = { x: pA.value.x - ux * extra, y: pA.value.y - uy * extra };
    createAuxSegment(start, { x: pB.value.x, y: pB.value.y }, {
      endId: pB.value.id,
      errorHint: "延长线生成失败",
    });
  }
}

function createMidpoint() {
  auxError.value = null;
  const seg = segment.value;
  if (!seg || !pA.value || !pB.value) {
    auxError.value = "请先选中线段";
    return;
  }

  const mid: XY = {
    x: (pA.value.x + pB.value.x) / 2,
    y: (pA.value.y + pB.value.y) / 2,
  };

  const res = geometry.addPointAtWorldPosition(mid.x, mid.y);
  if (!res.ok || !res.pointId) {
    auxError.value = res.message ?? "中点生成失败";
    return;
  }

  const owned = new Set<string>(seg.ownedPointIds ?? []);
  owned.add(res.pointId);
  geometry.scene.segments[seg.id] = { ...seg, ownedPointIds: [...owned] };
  geometry.setSelectedId(res.pointId);
}

function assertPointOnSegment(pid: string): { ok: true; pt: XY; len: number; nx: number; ny: number } | { ok: false; message: string } {
  if (!pA.value || !pB.value) return { ok: false, message: "请先选中线段" };
  const pt = geometry.scene.points[pid];
  if (!pt) return { ok: false, message: "未找到该点" };

  const dx = pB.value.x - pA.value.x;
  const dy = pB.value.y - pA.value.y;
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) return { ok: false, message: "线段长度过小" };

  const vx = pt.x - pA.value.x;
  const vy = pt.y - pA.value.y;
  const cross = Math.abs(vx * dy - vy * dx);
  if (cross > 1e-6 * len) return { ok: false, message: "该点不在线段上" };

  const dot = vx * dx + vy * dy;
  if (dot < -1e-6 || dot > len * len + 1e-6) return { ok: false, message: "该点不在线段范围内" };

  const nx = -dy / len;
  const ny = dx / len;
  return { ok: true, pt: { x: pt.x, y: pt.y }, len, nx, ny };
}

function createPerpendicularAt(pointId: string) {
  auxError.value = null;
  const chk = assertPointOnSegment(pointId);
  if (!chk.ok) {
    auxError.value = chk.message;
    return;
  }

  const factor = auxSpanFactor();
  const span = Math.max(chk.len * 0.6 * factor, 3 * factor);
  const half = span / 2;
  const a: XY = { x: chk.pt.x - chk.nx * half, y: chk.pt.y - chk.ny * half };
  const b: XY = { x: chk.pt.x + chk.nx * half, y: chk.pt.y + chk.ny * half };

  createAuxSegment(a, b, { errorHint: "垂线生成失败" });
}

function createAngleBisector() {
  auxError.value = null;
  const v = point.value;
  if (!v) {
    auxError.value = "请先选中角的顶点";
    return;
  }

  const segs = incidentSegments.value;
  if (segs.length < 2) {
    auxError.value = "该点需要至少两条线段相连";
    return;
  }

  const [s1, s2] = segs;
  const otherId1 = s1.startPointId === v.id ? s1.endPointId : s1.startPointId;
  const otherId2 = s2.startPointId === v.id ? s2.endPointId : s2.startPointId;
  const p1 = geometry.scene.points[otherId1];
  const p2 = geometry.scene.points[otherId2];
  if (!p1 || !p2) {
    auxError.value = "关联线段缺少端点";
    return;
  }

  const v1x = p1.x - v.x;
  const v1y = p1.y - v.y;
  const v2x = p2.x - v.x;
  const v2y = p2.y - v.y;
  const l1 = Math.hypot(v1x, v1y);
  const l2 = Math.hypot(v2x, v2y);
  if (l1 < 1e-6 || l2 < 1e-6) {
    auxError.value = "相邻线段过短";
    return;
  }

  const u1x = v1x / l1;
  const u1y = v1y / l1;
  const u2x = v2x / l2;
  const u2y = v2y / l2;

  const sx = u1x + u2x;
  const sy = u1y + u2y;
  const sl = Math.hypot(sx, sy);
  if (sl < 1e-6) {
    auxError.value = "角度过于平直，无法生成角平分线";
    return;
  }

  const dirx = sx / sl;
  const diry = sy / sl;
  const base = (l1 + l2) / 2;
  const factor = auxSpanFactor();
  const span = Math.max(base * 0.6 * factor, 3 * factor);
  const end: XY = { x: v.x + dirx * span, y: v.y + diry * span };

  createAuxSegment({ x: v.x, y: v.y }, end, { startId: v.id, errorHint: "角平分线生成失败" });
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

async function copySceneCode() {
  if (!sceneCode.value) {
    copyHint.value = "暂无内容";
    return;
  }
  await safeCopyToClipboard(sceneCode.value, "已复制场景代码");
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

function circleLabelText(id: string): string | null {
  const c = geometry.scene.circles[id];
  if (!c) return null;
  const center = geometry.scene.points[c.centerPointId];
  const centerLabel = center?.label ?? c.centerPointId;
  return c.label ?? centerLabel;
}

function primitiveLabel(id: string): string {
  const p = geometry.scene.points[id];
  if (p) return p.label ?? id;

  const s = geometry.scene.segments[id];
  if (s) return s.label ?? id;

  const cLabel = circleLabelText(id);
  if (cLabel) return cLabel;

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

<style scoped>
.prop-panel button {
  outline: 2px solid transparent;
  outline-offset: 2px;
  transition: outline-color 0.15s ease;
}
.prop-panel button:focus-visible {
  outline-color: var(--accent);
}

/* creation-panel style for all property buttons except the tab pills */
.prop-panel button:not(.mode-pill) {
  border: 1px solid var(--border);
  background-color: var(--btn-bg);
  color: var(--text-primary);
  transition: outline-color 0.15s ease, border-color 0.15s ease, background-color 0.15s ease;
}
.prop-panel button:not(.mode-pill):hover {
  border-color: var(--accent);
  background-color: var(--btn-hover);
}
.prop-panel button:not(.mode-pill):disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
</style>
