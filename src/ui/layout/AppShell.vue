<template>
  <div class="min-h-screen flex flex-col bg-app text-primary">
    <ToastHost />
    <!-- 顶部栏：标题 + 模式切换 -->
    <header
      class="flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 sm:gap-4 px-3 sm:px-4 py-2 sm:py-0 border-b border-surface bg-app backdrop-blur"
    >
      <div class="flex items-center gap-2 flex-wrap">
        <!-- 模式切换（basic / ai），内部已连到 ui store -->
        <ModeSwitch />

        <!-- 主题切换 -->
        <select
          class="btn-ghost appearance-none pr-6 pl-2"
          :value="ui.theme"
          @change="onThemeSelect"
        >
          <option value="light">浅色</option>
          <option value="dark">深色</option>
          <option value="green">豆沙绿</option>
        </select>

        <!-- 桌面：左创建开关 -->
        <button
          type="button"
          class="hidden sm:inline-flex btn-ghost"
          @click="toggleLeft()"
        >
          <span class="mr-1">创建</span>
          <span class="text-secondary">{{ leftOpen ? "收起" : "展开" }}</span>
        </button>

        <!-- 小屏：创建面板开关 -->
        <button
          type="button"
          class="sm:hidden inline-flex btn-ghost"
          @click="toggleLeft()"
        >
          <span class="mr-1">创建</span>
          <span v-if="leftOpen" class="text-secondary">收起</span>
          <span v-else class="text-secondary">展开</span>
        </button>

        <!-- 桌面：右面板开关，文案随模式变化 -->
        <button
          type="button"
          class="hidden sm:inline-flex btn-ghost"
          @click="toggleRight()"
        >
          <span class="mr-1">{{ ui.mode === 'ai' ? '推理面板' : '属性面板' }}</span>
          <span class="text-secondary">{{ rightOpen ? '收起' : '展开' }}</span>
        </button>

        <!-- 小屏：右侧抽屉开关（随模式变文案） -->
        <button
          type="button"
          class="sm:hidden inline-flex btn-ghost"
          @click="toggleRight()"
        >
          <span class="mr-1">{{ ui.mode === 'ai' ? '推理面板' : '属性面板' }}</span>
          <span v-if="rightOpen" class="text-secondary">收起</span>
          <span v-else class="text-secondary">展开</span>
        </button>
      </div>

      <div class="flex items-center gap-3 flex-wrap justify-end w-full sm:w-auto">
        <!-- 状态信息：纯文本，不再是按钮视觉 -->
        <div class="hidden md:flex items-center gap-2 text-[11px] text-secondary">
          <span class="text-secondary">当前工具</span>
          <span class="font-semibold text-primary">{{ currentToolLabel }}</span>
          <span class="text-secondary">/</span>
          <span class="text-secondary">选中</span>
          <span class="font-semibold text-primary">{{ selectedLabel }}</span>
        </div>

        <!-- 撤销 / 清理类操作 -->
        <div class="flex items-center gap-2 flex-wrap justify-end pl-3 border-l border-surface/60">
          <button
            type="button"
            class="btn-ghost"
            :disabled="!geometry.canUndo"
            title="撤销 (Ctrl+Z)"
            @click="onUndo"
          >撤销</button>
          <button
            type="button"
            class="btn-ghost"
            :disabled="!geometry.canRedo"
            title="重做 (Ctrl+Shift+Z / Ctrl+Y)"
            @click="onRedo"
          >重做</button>

          <button
            type="button"
            class="btn-ghost"
            title="清空当前场景（不可撤销）"
            @click="onClearScene"
          >新建空白</button>
          <button
            type="button"
            class="btn-danger"
            :disabled="!selectedId"
            @click="onDeleteSelected"
          >删除</button>
        </div>

        <!-- 登录入口保持在最右侧 -->
        <div class="flex items-center ml-1 relative">
          <template v-if="!auth.loggedIn">
            <div class="relative" @keydown.esc.stop.prevent="loginFormOpen = false">
              <button
                type="button"
                class="btn-ghost"
                @click="toggleLoginForm"
                :aria-expanded="loginFormOpen"
              >登录</button>
            </div>

            <Teleport to="body">
              <div v-if="loginFormOpen" class="fixed inset-0 z-[1200] pointer-events-none">
                <div class="absolute inset-0 bg-black/35" @click="loginFormOpen = false"></div>
                <div
                  class="absolute inset-0 flex items-start sm:items-center justify-center px-3 sm:px-6 py-16 sm:py-0 pointer-events-none"
                >
                  <div
                    class="w-full max-w-sm rounded-lg border border-surface bg-surface shadow-lg overflow-hidden p-4 sm:p-5 space-y-3 pointer-events-auto"
                    @click.stop
                  >
                    <div class="flex items-center justify-between text-[12px] text-secondary font-semibold">
                      <span>{{ authMode === "login" ? "登录后端" : "注册并登录" }}</span>
                      <div class="inline-flex rounded-md border border-surface overflow-hidden text-xs">
                        <button
                          type="button"
                          class="px-2 py-1"
                          :class="authMode === 'login' ? 'bg-surface-strong text-primary' : 'text-secondary'"
                          @click="switchAuthMode('login')"
                        >登录</button>
                        <button
                          type="button"
                          class="px-2 py-1"
                          :class="authMode === 'register' ? 'bg-surface-strong text-primary' : 'text-secondary'"
                          @click="switchAuthMode('register')"
                        >注册</button>
                      </div>
                    </div>
                    <div class="text-[12px] text-secondary truncate" :title="backendBaseUrl">后端：{{ backendBaseUrl }}</div>
                    <label class="flex items-center gap-3 text-sm text-secondary">
                      <span class="min-w-[60px] text-right">用户名</span>
                      <input v-model="loginName" class="input flex-1 text-sm h-10" type="text" autocomplete="username" />
                    </label>
                    <label class="flex items-center gap-3 text-sm text-secondary">
                      <span class="min-w-[60px] text-right">密码</span>
                      <input v-model="loginPass" class="input flex-1 text-sm h-10" type="password" autocomplete="current-password" />
                    </label>
                    <div class="text-[12px] text-secondary leading-snug">
                      {{ authMode === "login" ? "已注册请登录；若失败可切换注册。" : "密码需至少 6 位，注册后自动登录。" }}
                    </div>
                    <div v-if="loginError" class="text-[12px] text-rose-400">{{ loginError }}</div>
                    <div class="flex items-center justify-end gap-2 text-sm">
                      <button type="button" class="btn-ghost px-3 py-1" @click="loginFormOpen = false">取消</button>
                      <button
                        type="button"
                        class="btn-primary px-4 py-1.5"
                        :disabled="loginLoading"
                        @click="handleAuthSubmit"
                      >{{ loginLoading ? (authMode === "login" ? "登录中" : "注册中") : (authMode === "login" ? "登录" : "注册") }}</button>
                    </div>
                    </div>
                </div>
              </div>
            </Teleport>
          </template>

          <div v-else class="relative" @keydown.esc.stop.prevent="closeUserMenu">
            <button
              ref="userMenuAnchor"
              type="button"
              :class="[
                'flex items-center justify-center w-9 h-9 rounded-full border bg-surface/60 text-sm font-semibold text-primary shadow-sm transition-colors',
                userMenuOpen
                  ? 'border-[var(--accent)] text-[var(--accent)] bg-[var(--bg-surface-strong)] shadow-[0_0_0_1px_var(--accent-soft)]'
                  : 'border-surface/70 hover:border-[var(--accent)] hover:text-[var(--accent)]'
              ]"
              @click.stop="toggleUserMenu"
              :aria-expanded="userMenuOpen"
              aria-label="用户菜单"
            >{{ userInitial }}</button>

            <Teleport to="body">
              <div
                v-if="userMenuOpen"
                ref="userMenuPanel"
                class="fixed w-44 rounded-lg border border-surface bg-surface shadow-xl overflow-hidden z-[500]"
                :style="{ top: `${menuPosition.top}px`, left: `${menuPosition.left}px` }"
                @click.stop
              >
                <div class="px-3 py-2 text-[11px] text-secondary border-b border-surface/60">已登录</div>
                <div class="px-3 py-2 text-sm text-primary truncate">{{ auth.userName }}</div>
                <div class="px-3 py-2 text-[11px] text-secondary border-t border-surface/60 space-y-1">
                  <div class="flex items-center justify-between">
                    <span>后端</span>
                    <span class="text-[10px] text-primary truncate max-w-[120px]" :title="backendBaseUrl">{{ backendBaseUrl }}</span>
                  </div>
                  <div class="flex items-center justify-between">
                    <span>CSRF</span>
                    <span :class="authStatus.csrfReady ? 'text-emerald-400' : 'text-rose-400'">{{ authStatus.csrfReady ? '已同步' : '缺失' }}</span>
                  </div>
                </div>
                <button
                  type="button"
                  class="w-full text-left px-3 py-2 text-[13px] hover:bg-surface-strong"
                  @click="handleCheckMe"
                >校验登录（/auth/me）</button>
                <button
                  type="button"
                  class="w-full text-left px-3 py-2 text-[13px] hover:bg-surface-strong"
                  @click="handleLogoutAndClose"
                >退出登录</button>
              </div>
            </Teleport>
          </div>
        </div>
      </div>
    </header>

    <!-- 主体：Canvas 全宽，左右侧栏为覆盖式，不挤压画布 -->
    <main class="relative flex-1 min-h-0 bg-app overflow-hidden">
      <CanvasView class="absolute inset-0 w-full h-full" />

      <!-- 左侧浮层（桌面） -->
      <transition name="slide-left">
        <aside
          v-if="leftOpen"
          class="flex flex-col fixed bottom-0 left-0 right-0 sm:absolute sm:top-0 sm:bottom-0 sm:left-0 sm:right-auto w-full sm:w-80 sm:max-w-sm max-h-[76vh] sm:max-h-none border-t sm:border-t-0 sm:border-r border-slate-800 bg-slate-900/95 shadow-xl z-40 rounded-t-lg sm:rounded-none"
        >
          <div class="px-3 py-2 flex items-center justify-between border-b border-slate-800 text-[11px] font-semibold text-slate-300">
            <span>创建</span>
            <button type="button" class="text-slate-400 hover:text-slate-200" @click="leftOpen = false">收起</button>
          </div>

          <div class="flex-1 overflow-y-auto px-3 py-3 space-y-3 text-[11px] text-slate-300">
            <div class="rounded-md border border-slate-800 bg-slate-900/70 p-2 space-y-2">
              <div class="flex items-center justify-between text-xs text-slate-200 font-semibold">
                <span>基础图形 · 交互</span>
                <span class="text-[10px] text-slate-500">点 / 线段 / 圆</span>
              </div>
              <div class="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  :class="[
                    creationToggleBase,
                    geometry.currentTool === 'point' ? creationToggleActive : ''
                  ]"
                  @click="geometry.setCurrentTool('point')"
                >点</button>
                <button
                  type="button"
                  :class="[
                    creationToggleBase,
                    geometry.currentTool === 'segment' ? creationToggleActive : ''
                  ]"
                  @click="geometry.setCurrentTool('segment')"
                >线段</button>
                <button
                  type="button"
                  :class="[
                    creationToggleBase,
                    geometry.currentTool === 'circle' ? creationToggleActive : ''
                  ]"
                  @click="geometry.setCurrentTool('circle')"
                >圆</button>
              </div>
              <p class="text-[10px] leading-relaxed text-slate-500">点选/拖拽即可创建；生成后自动选中，可配合表达式参数表单使用。</p>
            </div>

            <div class="rounded-md border border-slate-800 bg-slate-900/70 p-2 space-y-2">
              <div class="flex items-center justify-between text-xs text-slate-200 font-semibold">
                <span>组合图形 · 交互</span>
                <span class="text-[10px] text-slate-500">多边形/组合</span>
              </div>
              <div class="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  :class="[
                    creationToggleBase,
                    geometry.currentTool === 'composite' ? creationToggleActive : ''
                  ]"
                  @click="geometry.setCurrentTool('composite')"
                >多边形</button>
                <span class="text-[10px] text-slate-500 self-center">依次点选顶点，回到首点闭合生成组合</span>
              </div>
            </div>

            <div class="rounded-md border border-slate-800 bg-slate-900/70 p-2 space-y-2">
              <div class="flex items-center justify-between text-xs text-slate-200 font-semibold">
                <span>基础图形 · 表达式/参数创建</span>
                <span class="text-[10px] text-slate-500">支持根号/分数/π/变量</span>
              </div>
              <div class="space-y-3">
                <div class="rounded border border-slate-800 bg-slate-950/30 p-2 space-y-2">
                  <div class="flex items-center justify-between text-[11px] text-slate-200 font-semibold">
                    <span>点</span>
                    <span class="text-[10px] text-slate-500">回车提交</span>
                  </div>
                  <div class="grid grid-cols-2 gap-2">
                    <label class="block">
                      <div class="text-[10px] text-slate-400 mb-1">x</div>
                      <input v-model="newX" class="w-full rounded border border-slate-700 bg-slate-950/40 px-2 py-1 text-[11px] font-mono text-slate-100 outline-none focus:border-sky-500/70" placeholder="如 1/2, sqrt(2), pi" @keydown.enter.prevent="createPoint" />
                    </label>
                    <label class="block">
                      <div class="text-[10px] text-slate-400 mb-1">y</div>
                      <input v-model="newY" class="w-full rounded border border-slate-700 bg-slate-950/40 px-2 py-1 text-[11px] font-mono text-slate-100 outline-none focus:border-sky-500/70" placeholder="如 0, -1, pi/3" @keydown.enter.prevent="createPoint" />
                    </label>
                  </div>
                  <div class="flex items-center gap-2">
                    <button type="button" :class="primaryButton" @click="createPoint">创建点</button>
                    <button type="button" :class="primaryButton" @click="resetCreateForm">重置</button>
                  </div>
                  <div v-if="createError" class="text-[10px] text-rose-300">{{ createError }}</div>
                </div>

                <div class="rounded border border-slate-800 bg-slate-950/30 p-2 space-y-2">
                  <div class="text-[11px] text-slate-200 font-semibold">线段</div>
                  <div class="grid grid-cols-2 gap-2 text-[11px] text-slate-200">
                    <label class="flex flex-col gap-1">
                      <span>Ax</span>
                      <input v-model="segInputs.x1" type="text" class="w-full rounded-md bg-slate-800/80 border border-slate-700 px-2 py-1 text-[11px] text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-indigo-500" placeholder="如 sqrt(2)" />
                    </label>
                    <label class="flex flex-col gap-1">
                      <span>Ay</span>
                      <input v-model="segInputs.y1" type="text" class="w-full rounded-md bg-slate-800/80 border border-slate-700 px-2 py-1 text-[11px] text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-indigo-500" placeholder="如 -1/2" />
                    </label>
                    <label class="flex flex-col gap-1">
                      <span>Bx</span>
                      <input v-model="segInputs.x2" type="text" class="w-full rounded-md bg-slate-800/80 border border-slate-700 px-2 py-1 text-[11px] text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-indigo-500" placeholder="如 3" />
                    </label>
                    <label class="flex flex-col gap-1">
                      <span>By</span>
                      <input v-model="segInputs.y2" type="text" class="w-full rounded-md bg-slate-800/80 border border-slate-700 px-2 py-1 text-[11px] text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-indigo-500" placeholder="如 0" />
                    </label>
                  </div>
                  <button type="button" :class="primaryButton" @click="createSegmentByParams">创建线段</button>
                  <div v-if="segError" class="text-[10px] text-rose-300">{{ segError }}</div>
                </div>

                <div class="rounded border border-slate-800 bg-slate-950/30 p-2 space-y-2">
                  <div class="text-[11px] text-slate-200 font-semibold">圆</div>
                  <div class="grid grid-cols-3 gap-2 text-[11px] text-slate-200">
                    <label class="flex flex-col gap-1">
                      <span>Cx</span>
                      <input v-model="circleInputs.cx" type="text" class="w-full rounded-md bg-slate-800/80 border border-slate-700 px-2 py-1 text-[11px] text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-indigo-500" placeholder="如 0" />
                    </label>
                    <label class="flex flex-col gap-1">
                      <span>Cy</span>
                      <input v-model="circleInputs.cy" type="text" class="w-full rounded-md bg-slate-800/80 border border-slate-700 px-2 py-1 text-[11px] text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-indigo-500" placeholder="如 1/3" />
                    </label>
                    <label class="flex flex-col gap-1">
                      <span>半径</span>
                      <input v-model="circleInputs.r" type="text" class="w-full rounded-md bg-slate-800/80 border border-slate-700 px-2 py-1 text-[11px] text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-indigo-500" placeholder="如 sqrt(5)" />
                    </label>
                  </div>
                  <button type="button" :class="primaryButton" @click="createCircleByParams">创建圆</button>
                  <div v-if="circleError" class="text-[10px] text-rose-300">{{ circleError }}</div>
                </div>
              </div>
            </div>

            <div class="rounded-md border border-slate-800 bg-slate-900/70 p-2 space-y-2">
              <div class="flex items-center justify-between text-xs font-semibold text-slate-200">
                <span>组合图形 · 快捷模板</span>
                <span class="text-[10px] text-slate-500">一键生成并选中</span>
              </div>
              <div class="text-[10px] text-slate-500">使用默认参数，生成后自动选中，可再用属性面板调整。</div>
              <div class="space-y-2">
                <div v-for="group in templateGroups" :key="group.key" class="rounded border border-slate-800/80 bg-slate-950/30">
                  <button type="button" class="w-full flex items-center justify-between px-2 py-1 text-left text-[12px] text-slate-200 hover:bg-slate-800/40" @click="groupOpen[group.key] = !groupOpen[group.key]">
                    <span>{{ group.label }}</span>
                    <span class="text-[10px] text-slate-500">{{ groupOpen[group.key] ? '收起' : '展开' }}</span>
                  </button>
                  <div v-if="groupOpen[group.key]" class="p-2 space-y-1 border-t border-slate-800/80">
                    <button v-for="tplKey in group.items" :key="tplKey" type="button" :class="['w-full', primaryButton]" @click="createTemplate(tplKey as TemplateKey)">{{ templateLabel(tplKey as TemplateKey) }}（默认）</button>
                  </div>
                </div>
              </div>
            </div>

            <div class="rounded-md border border-slate-800 bg-slate-900/70 p-2 space-y-2">
              <div class="flex items-center justify-between text-xs font-semibold text-slate-200">
                <span>组合图形 · 参数/表达式</span>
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
                  <input v-model="paramInputs[field.key]" type="text" class="w-full rounded-md bg-slate-800/80 border border-slate-700 px-2 py-1 text-[11px] text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-indigo-500" :placeholder="`${field.placeholder} 或表达式`" />
                </label>
              </div>
              <div class="flex items-center justify-between gap-2 text-[11px] text-slate-200">
                <span class="text-slate-400">支持表达式；角度可为 0；其余需为正数</span>
                <button type="button" :class="primaryButton" @click="createTemplateWithParams">按参数生成</button>
              </div>
              <div v-if="paramError" class="text-[10px] text-rose-300">{{ paramError }}</div>
            </div>

            <div class="rounded-md border border-slate-800 bg-slate-900/70 p-2 space-y-2">
              <div class="flex items-center justify-between text-xs font-semibold text-slate-200">
                <span>自定义多边形</span>
                <span class="text-[10px] text-slate-500">坐标支持表达式</span>
              </div>
              <input v-model="customPointsInput" type="text" class="w-full rounded-md bg-slate-800/80 border border-slate-700 px-2 py-1 text-[11px] text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-indigo-500" placeholder="-2,0; 2,0; 0,2.5" @keyup.enter="createCustomComposite" />
              <div class="flex items-start justify-between gap-2">
                <p class="text-[10px] leading-relaxed text-slate-500">分号分隔点，逗号分隔坐标；支持表达式（如 sqrt(2)/2），至少三个点自动闭合。</p>
                <button type="button" :class="['whitespace-nowrap', primaryButton]" @click="createCustomComposite">生成</button>
              </div>
              <div v-if="customError" class="text-[10px] text-rose-300">{{ customError }}</div>
            </div>
          </div>
        </aside>
      </transition>

      <!-- 右侧浮层（桌面） -->
      <transition name="slide-right">
        <aside
          v-if="rightOpen"
          class="hidden md:flex flex-col absolute inset-y-0 right-0 w-80 max-w-xs border-l border-slate-800 bg-slate-900/95 shadow-xl z-40"
        >
          <header class="px-3 py-2 border-b border-slate-800 flex items-center justify-between">
            <span class="font-semibold text-xs tracking-wide uppercase text-slate-300">{{ ui.mode === "basic" ? "属性面板" : "推理面板" }}</span>
            <button type="button" class="text-[11px] text-slate-400 hover:text-slate-200" @click="toggleRight()">收起</button>
          </header>
          <div class="flex-1 overflow-y-auto">
            <PropertiesPanelBasic v-if="ui.mode === 'basic'" />
            <PropertiesPanelAI v-else />
          </div>
        </aside>
      </transition>

      <!-- 小屏：右侧抽屉 -->
      <transition name="slide-right">
        <aside v-if="rightOpen" class="sm:hidden fixed inset-x-0 bottom-0 w-full max-h-[76vh] bg-slate-900 border-t border-slate-800 z-40 rounded-t-lg shadow-2xl">
          <div class="flex flex-col h-full w-full overflow-hidden">
            <header class="px-3 py-2 border-b border-slate-800 flex items-center justify-between">
              <span class="font-semibold text-xs tracking-wide uppercase text-slate-300">{{ ui.mode === "basic" ? "属性面板" : "推理面板" }}</span>
              <button type="button" class="text-[11px] text-slate-400 hover:text-slate-200" @click="toggleRight()">收起</button>
            </header>
            <div class="flex-1 overflow-y-auto">
              <PropertiesPanelBasic v-if="ui.mode === 'basic'" />
              <PropertiesPanelAI v-else />
            </div>
          </div>
        </aside>
      </transition>
    </main>

    <!-- 清空场景确认弹窗（统一样式） -->
    <div v-if="clearConfirm.open" class="fixed inset-0 z-50 flex items-center justify-center px-4">
      <div class="absolute inset-0 bg-black/60 backdrop-blur-sm" @click="settleClearScene(false)"></div>
      <div
        class="relative w-full max-w-md rounded-lg border border-slate-700 bg-slate-900 shadow-2xl text-slate-100"
        role="dialog"
        aria-modal="true"
        @click.stop
      >
        <div class="p-4 space-y-3">
          <div class="text-sm font-semibold">确认清空当前场景？</div>
          <p class="text-xs leading-relaxed text-slate-400">
            此操作不可撤销，但不会删除存档。若要保留当前内容，可先在「存储」标签保存一份再清空。
          </p>
          <div class="flex justify-end gap-2 pt-1">
            <button
              type="button"
              class="px-3 py-1 rounded border border-slate-700 text-slate-200 hover:bg-slate-800/60"
              @click="settleClearScene(false)"
            >取消</button>
            <button
              type="button"
              class="px-3 py-1 rounded border border-rose-500 bg-rose-600/90 text-white hover:bg-rose-500"
              @click="settleClearScene(true)"
            >确认清空</button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount, reactive, ref, watch, provide, nextTick } from "vue";
import { parseExpression, ExpressionError } from "@/core/expression/expression";

import CanvasView from "../../canvas/CanvasView.vue";
import ModeSwitch from "../../components/ModeSwitch.vue";
import GeometryToolSelector from "../../components/GeometryToolSelector.vue";
import { useUiStore, UITheme } from "../../stores/ui";
import { useAuthStore } from "@/stores/auth";
import { getApiBaseUrl } from "@/api/backend";
import { useToastStore } from "@/stores/toast";
import { CLEAR_SCENE_KEY, type ClearSceneHandler } from "@/ui/composables/useClearScene";
import { loadUserPrefs, saveUserPrefs } from "@/storage/userPrefs";
import ToastHost from "@/ui/components/ToastHost.vue";

import PropertiesPanelBasic from "../panels/PropertiesPanelBasic.vue";
import PropertiesPanelAI from "../panels/PropertiesPanelAI.vue";

// ✅ 新增：启动自动恢复
import { useGeometryStore } from "@/stores/geometry";
import { useViewStore } from "@/stores/view";

const ui = useUiStore();
const geometry = useGeometryStore();
const viewStore = useViewStore();
const auth = useAuthStore();
auth.bindBackendTokenSync();
const toast = useToastStore();
const selectedId = computed(() => geometry.selectedId);
const backendBaseUrl = getApiBaseUrl();
const authStatus = computed(() => ({
  loggedIn: auth.loggedIn,
  csrfReady: Boolean(auth.csrfToken),
}));
const loginFormOpen = ref(false);
const authMode = ref<"login" | "register">("login");
const loginName = ref("demo");
const loginPass = ref("demo");
const loginError = ref<string | null>(null);
const loginLoading = ref(false);
watch(
  () => auth.lastError,
  (msg) => {
    if (msg) toast.error(msg);
  }
);
const userMenuOpen = ref(false);
const userMenuAnchor = ref<HTMLElement | null>(null);
const userMenuPanel = ref<HTMLElement | null>(null);
const menuPosition = ref({ top: 56, left: 12 });
const userInitial = computed(() => {
  const name = auth.userName?.trim();
  if (!name) return "U";
  return name[0]?.toUpperCase?.() ?? "U";
});

const userPrefs = loadUserPrefs();

function applyTheme(theme: UITheme) {
  document.documentElement.setAttribute("data-theme", theme);
  document.body.setAttribute("data-theme", theme);
}

ui.setTheme(userPrefs.theme);
applyTheme(userPrefs.theme);

function toggleLoginForm() {
  loginFormOpen.value = !loginFormOpen.value;
  userMenuOpen.value = false;
  loginError.value = null;
}

function switchAuthMode(mode: "login" | "register") {
  authMode.value = mode;
  loginError.value = null;
}

function formatAuthError(message: string, code?: string, retryAfterMs?: number | null): string {
  if (code === "USER_EXISTS") return "用户名已存在，请更换";
  if (code === "PASSWORD_WEAK") return "密码过短，至少 6 位";
  if (code === "AUTH_INVALID") return "用户名或密码不正确";
  if (code === "RATE_LIMITED" && retryAfterMs) return `操作过于频繁，请 ${Math.ceil(retryAfterMs / 1000)} 秒后重试`;
  return message;
}

async function handleAuthSubmit() {
  loginError.value = null;
  loginLoading.value = true;
  try {
    const payload = { username: loginName.value, password: loginPass.value };
    const res = authMode.value === "login" ? await auth.login(payload) : await auth.register(payload);
    if (!res.ok) {
      const friendly = formatAuthError(res.message, res.code, res.retryAfterMs);
      loginError.value = friendly;
      toast.error(`${authMode.value === "login" ? "登录" : "注册"}失败：${friendly}`);
      return;
    }
    loginFormOpen.value = false;
    await auth.fetchMe();
  } catch (err) {
    const message = err instanceof Error ? err.message : `${authMode.value === "login" ? "登录" : "注册"}请求失败，请检查网络或后端服务`;
    loginError.value = message;
    toast.error(message);
  } finally {
    loginLoading.value = false;
  }
}

async function handleLogout() {
  userMenuOpen.value = false;
  await auth.logout();
}

async function handleLogoutAndClose() {
  await handleLogout();
  userMenuOpen.value = false;
}

async function handleCheckMe() {
  const res = await auth.fetchMe();
  if (res.ok) {
    toast.success("登录有效");
  } else {
    toast.error(res.message || "校验失败");
  }
}

function updateUserMenuPosition() {
  const el = userMenuAnchor.value;
  if (!el) return;
  const rect = el.getBoundingClientRect();
  const width = 176; // w-44
  const left = Math.min(Math.max(8, rect.left), window.innerWidth - width - 8);
  menuPosition.value = {
    top: rect.bottom + 2,
    left,
  };
}

function toggleUserMenu() {
  userMenuOpen.value = !userMenuOpen.value;
  if (userMenuOpen.value) {
    nextTick(updateUserMenuPosition);
  }
}

function closeUserMenu() {
  userMenuOpen.value = false;
}

function handleResize() {
  if (userMenuOpen.value) updateUserMenuPosition();
}

function handleDocumentClick(evt: MouseEvent) {
  const target = evt.target as Node | null;
  if (!target) return;
  if (userMenuAnchor.value?.contains(target)) return;
  if (userMenuPanel.value?.contains(target)) return;
  closeUserMenu();
}

watch(
  () => auth.loggedIn,
  (ok) => {
    if (ok) loginFormOpen.value = false;
  }
);

function isTypingNow(): boolean {
  const el = document.activeElement as HTMLElement | null;
  if (!el) return false;
  const tag = el.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || el.isContentEditable;
}

const buttonBase = "btn-ghost px-3 py-1 font-semibold";
const primaryButton = `${buttonBase}`;
const creationToggleBase = `${buttonBase}`;
const creationToggleActive = "border-[var(--accent)] text-primary bg-[var(--bg-surface-strong)] shadow-[0_0_0_1px_var(--accent-soft)]";

const leftOpen = ref(false);
const autoCenterOnCreate = ref(userPrefs.autoCenterOnCreate);
const isSmallScreen = ref(false);
const rightOpen = computed(() => (ui.mode === "basic" ? ui.isRightPanelOpen : ui.isAiPanelOpen));
let screenMq: MediaQueryList | null = null;

type ClearConfirmResolver = (ok: boolean) => void;

const clearConfirm = reactive({
  open: false,
  resolver: null as ClearConfirmResolver | null,
});

let pendingClearPromise: Promise<boolean> | null = null;

function requestClearScene(): Promise<boolean> {
  if (pendingClearPromise) return pendingClearPromise;

  clearConfirm.open = true;
  pendingClearPromise = new Promise<boolean>((resolve) => {
    clearConfirm.resolver = resolve;
  });

  return pendingClearPromise;
}

function settleClearScene(ok: boolean) {
  if (!pendingClearPromise) {
    clearConfirm.open = false;
    clearConfirm.resolver = null;
    return;
  }

  clearConfirm.open = false;
  clearConfirm.resolver?.(ok);
  clearConfirm.resolver = null;
  pendingClearPromise = null;
}

function performClearScene() {
  geometry.clearAll();
  viewStore.reset();
}

const clearSceneWithConfirm: ClearSceneHandler = async () => {
  const ok = await requestClearScene();
  if (!ok) return false;
  performClearScene();
  return true;
};

provide(CLEAR_SCENE_KEY, clearSceneWithConfirm);

function syncScreenSize() {
  if (screenMq) {
    isSmallScreen.value = screenMq.matches;
  } else {
    isSmallScreen.value = window.matchMedia("(max-width: 639px)").matches;
  }
}

watch(
  () => ui.theme,
  (t) => {
    applyTheme(t);
    saveUserPrefs({ theme: t });
  },
  { immediate: false }
);

watch(
  () => auth.loggedIn,
  (loggedIn) => {
    if (!loggedIn) userMenuOpen.value = false;
  }
);

watch(autoCenterOnCreate, (val) => {
  saveUserPrefs({ autoCenterOnCreate: val });
});

watch(rightOpen, (open) => {
  if (open && isSmallScreen.value) leftOpen.value = false;
});

watch(leftOpen, (open) => {
  if (open && isSmallScreen.value) {
    ui.isRightPanelOpen = false;
    ui.isAiPanelOpen = false;
  }
});

function onThemeSelect(event: Event) {
  const value = (event.target as HTMLSelectElement).value as UITheme;
  ui.setTheme(value);
}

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
const segError = ref<string | null>(null);
const circleError = ref<string | null>(null);

const segInputs = reactive({
  x1: "0",
  y1: "0",
  x2: "3",
  y2: "0",
});

const circleInputs = reactive({
  cx: "0",
  cy: "0",
  r: "2",
});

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

type ExprParseResult = { ok: boolean; value?: number; message?: string };

function evalExpr(raw: string): ExprParseResult {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: false, message: "请输入值" };
  try {
    const val = parseExpression(trimmed).evaluate();
    if (!Number.isFinite(val)) return { ok: false, message: "结果不是有限数" };
    return { ok: true, value: val };
  } catch (err: any) {
    const message = err instanceof ExpressionError ? err.message : String(err);
    return { ok: false, message };
  }
}

// 表达式创建点（左侧创建面板使用）
const newX = ref("0");
const newY = ref("0");
const createError = ref<string | null>(null);

onMounted(async () => {
  // 自动恢复登录会话（使用 refresh cookie + 持久化 CSRF）
  await auth.bootstrapFromStorage();

  // ✅ 刷新/重开页面：自动恢复本地 autosave
  const res = geometry.restoreAutosave();

  // 默认回到点工具，避免意外停留在组合/多边形模式
  geometry.setCurrentTool("point");

  // 不强制提示，避免打扰；你要排查可以临时打开下面日志
  // console.log("[VG] auto-restore:", res);
  window.addEventListener("keydown", handleGlobalKeydown);
  window.addEventListener("beforeunload", handleBeforeUnload);
  window.addEventListener("resize", handleResize);
  document.addEventListener("click", handleDocumentClick, true);
  screenMq = window.matchMedia("(max-width: 639px)");
  syncScreenSize();
  screenMq.addEventListener("change", syncScreenSize);
});

onBeforeUnmount(() => {
  window.removeEventListener("keydown", handleGlobalKeydown);
  window.removeEventListener("beforeunload", handleBeforeUnload);
  window.removeEventListener("resize", handleResize);
  document.removeEventListener("click", handleDocumentClick, true);
  if (screenMq) {
    screenMq.removeEventListener("change", syncScreenSize);
  }
});

function handleBeforeUnload() {
  geometry.flushAutosave(true);
}

function toggleRight() {
  if (ui.mode === "basic") {
    const next = !ui.isRightPanelOpen;
    ui.isRightPanelOpen = next;
    if (isSmallScreen.value && next) {
      ui.isAiPanelOpen = false;
      leftOpen.value = false;
    }
  } else {
    const next = !ui.isAiPanelOpen;
    ui.isAiPanelOpen = next;
    if (isSmallScreen.value && next) {
      ui.isRightPanelOpen = false;
      leftOpen.value = false;
    }
  }
}

function toggleLeft() {
  const next = !leftOpen.value;
  leftOpen.value = next;
  if (next && isSmallScreen.value) {
    ui.isRightPanelOpen = false;
    ui.isAiPanelOpen = false;
  }
}

function handleGlobalKeydown(evt: KeyboardEvent) {
  if (isTypingNow()) return;
  const mod = evt.metaKey || evt.ctrlKey;
  const key = evt.key.toLowerCase();

  if (mod && !evt.shiftKey && key === "z") {
    evt.preventDefault();
    onUndo();
    return;
  }

  if (mod && (key === "y" || (evt.shiftKey && key === "z"))) {
    evt.preventDefault();
    onRedo();
    return;
  }

  if (mod && evt.shiftKey && evt.key.toLowerCase() === "n") {
    evt.preventDefault();
    onClearScene();
  }
}

function deriveCircleLabel(id: string): string | null {
  const c = geometry.scene.circles[id];
  if (!c) return null;
  const center = geometry.scene.points[c.centerPointId];
  const centerLabel = center?.label;
  return c.label ?? centerLabel ?? c.id;
}

function deriveCompositeLabel(id: string): string | null {
  const cmp = geometry.scene.composites?.[id];
  if (!cmp) return null;

  const pointLabels = new Set<string>();
  for (const childId of cmp.children ?? []) {
    const seg = geometry.scene.segments[childId];
    if (seg) {
      const a = geometry.scene.points[seg.startPointId]?.label;
      const b = geometry.scene.points[seg.endPointId]?.label;
      if (a) pointLabels.add(a);
      if (b) pointLabels.add(b);
      continue;
    }
    const p = geometry.scene.points[childId];
    if (p?.label) pointLabels.add(p.label);
  }

  if (pointLabels.size > 0) return [...pointLabels].join("");
  if (cmp.label) return cmp.label;
  if (cmp.templateKey) return `组合${cmp.templateKey}`;
  return `组合${id}`;
}

const selectedLabel = computed(() => {
  const id = selectedId.value;
  if (!id) return "未选中";

  const p = geometry.scene.points[id];
  if (p?.label) return p.label;

  const s = geometry.scene.segments[id];
  if (s) return s.label ?? `${geometry.scene.points[s.startPointId]?.label ?? "P"}${geometry.scene.points[s.endPointId]?.label ?? "P"}`;

  const cLabel = deriveCircleLabel(id);
  if (cLabel) return cLabel;

  const r = geometry.scene.relations?.[id];
  if (r) return r.relationType ?? "关系";

  const cmpLabel = deriveCompositeLabel(id);
  if (cmpLabel) return cmpLabel;

  return id;
});

const currentToolLabel = computed(() => {
  const map: Record<string, string> = {
    point: "点",
    segment: "线段",
    circle: "圆",
    composite: "多边形",
  };
  return map[geometry.currentTool] ?? "未选择";
});

function onUndo() {
  geometry.undo();
}

function onRedo() {
  geometry.redo();
}

function onDeleteSelected() {
  const id = selectedId.value;
  if (!id) return;
  geometry.deleteElementById(id);
  geometry.clearSelection();
}

async function onClearScene() {
  await clearSceneWithConfirm();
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

function createSegmentByParams() {
  segError.value = null;

  const resA = geometry.addPointFromInput(segInputs.x1, segInputs.y1);
  if (!resA.ok || !resA.pointId) {
    segError.value = resA.message ?? "点 A 创建失败";
    return;
  }

  const resB = geometry.addPointFromInput(segInputs.x2, segInputs.y2);
  if (!resB.ok || !resB.pointId) {
    segError.value = resB.message ?? "点 B 创建失败";
    return;
  }

  const segRes = geometry.addSegmentBetweenPoints(resA.pointId, resB.pointId);
  if (!segRes.ok || !segRes.segmentId) {
    segError.value = segRes.message ?? "线段创建失败";
    return;
  }

  geometry.setSelectedId(segRes.segmentId);
  autoCenterScene();
}

function createCircleByParams() {
  circleError.value = null;

  const circleRes = geometry.addCircleFromInput(circleInputs.cx, circleInputs.cy, circleInputs.r);
  if (!circleRes.ok || !circleRes.circleId) {
    circleError.value = circleRes.message ?? "圆创建失败";
    return;
  }

  geometry.setSelectedId(circleRes.circleId);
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
    const parsed = evalExpr(raw ?? "");
    const isAngle = field.key === "angleDeg";
    if (!parsed.ok || parsed.value === undefined) {
      paramError.value = `${field.label} 解析失败：${parsed.message ?? ""}`;
      return;
    }
    const valid = isAngle ? parsed.value >= 0 : parsed.value > 0;
    if (!valid) {
      paramError.value = `${field.label} 需为${isAngle ? "非负数" : "正数"}`;
      return;
    }
    payload[field.key] = parsed.value;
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
    const xr = evalExpr(xs ?? "");
    const yr = evalExpr(ys ?? "");
    if (!xr.ok || xr.value === undefined) return { ok: false, message: `x 解析失败：${xr.message ?? part}` };
    if (!yr.ok || yr.value === undefined) return { ok: false, message: `y 解析失败：${yr.message ?? part}` };
    points.push({ x: xr.value, y: yr.value });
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
.slide-left-enter-active,
.slide-left-leave-active,
.slide-right-enter-active,
.slide-right-leave-active {
  transition: transform 0.18s ease-out, opacity 0.18s ease-out;
}

.slide-left-enter-from,
.slide-left-leave-to {
  transform: translateX(-100%);
  opacity: 0;
}

.slide-right-enter-from,
.slide-right-leave-to {
  transform: translateX(100%);
  opacity: 0;
}

@media (max-width: 639px) {
  .slide-left-enter-from,
  .slide-left-leave-to,
  .slide-right-enter-from,
  .slide-right-leave-to {
    transform: translateY(100%);
  }
}
</style>
