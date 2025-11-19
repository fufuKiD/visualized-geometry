# Visualized Geometry — 设计文档 (v1.0)

- 文档位置：`docs/shared/design.md`
- 适用对象：前端工程师、后端工程师（未来）、测试、项目管理
- 范围：MVP（FR1–FR3）对应的实现设计

---

## 1. 系统概览

Visualized Geometry 是一个基于浏览器的几何可视化工具，通过**表达式输入**（如 `sqrt(2)`、`pi/3`）来创建和操作平面几何对象（点、线段、圆、三角形、矩形等），并实时显示属性和几何关系（FR1–FR3）。

### 1.1 架构整体

- **前端**（当前重点）
  - 框架：Vue 3 + Vite
  - 状态管理：Pinia
  - 几何引擎：CindyJS
  - 数学解析：math.js
  - 公式渲染：KaTeX
  - 本地存储：`localStorage`（MVP），未来过渡到 REST API

- **后端**（MVP 不实现，仅预留）
  - 未来规划：Node.js + Express + PostgreSQL，提供 `/api/drawings` 等接口

前端是单页应用（SPA），所有核心逻辑都在浏览器中完成。

---

## 2. 前端架构设计

### 2.1 技术栈与层次

前端大致分为三层：

1. **视图层（Vue 组件）**
   - `App.vue`：应用入口
   - `Canvas.vue`：几何画布（包装 CindyJS）
   - `Toolbar.vue`：工具栏（创建/编辑/保存/加载）
   - `PropertiesPanel.vue`：属性面板
   - 若干对话框组件：如 `SaveLoadDialog.vue`

2. **状态层（Pinia Store）**
   - `geometryStore`：存储点/线/圆/多边形等数据
   - `uiStore`：控制 UI 状态（选中元素、当前工具模式、弹窗开关等）

3. **几何引擎与工具层**
   - `CindyJS`：负责图形渲染与几何运算
   - `math.js`：解析用户输入的表达式
   - `KaTeX`：渲染属性中的数学表达式

### 2.2 核心组件结构

```text
App.vue
 ├── Layout（可选，或直接在 App 中排版）
 │    ├── Toolbar.vue
 │    ├── Canvas.vue
 │    └── PropertiesPanel.vue
 └── SaveLoadDialog.vue（按需挂载）
````

三大核心组件都通过 Pinia Store 共享数据，不直接彼此传复杂 props。

---

## 3. 模块与组件设计

### 3.1 App.vue

**职责**

* 初始化 Pinia
* 布局主界面
* 注册/挂载全局组件（如 KaTeX 插件）

**主要内容**

* 使用 `<Toolbar />`、`<Canvas />`、`<PropertiesPanel />` 进行排版
* 负责全局对话框（如保存/加载弹窗）的显示与关闭逻辑

---

### 3.2 Canvas.vue

**职责**

* 挂载并控制 CindyJS 实例
* 根据 Store 中的几何元素渲染画面
* 响应用户在画布中的点击、选中、拖动等事件
* 将来自 CindyJS 的事件（如选中点/线）同步回 Store

**关键点**

* Canvas 本身可以是一个 `div`，CindyJS 会接管其中的 `<canvas>` 或 DOM
* 初始化时，通过 `CindyJS({ ...config })` 创建实例并存到 `ref(cindyInstance)`

**伪代码**

```js
// Canvas.vue (script setup 思路伪代码)
const store = useGeometryStore()
const uiStore = useUiStore()
const cindyInstance = ref(null)

onMounted(() => {
  cindyInstance.value = CindyJS({
    canvasname: 'CSCanvas',
    scripts: 'cs*',
    geometry: [], // 初次为空，后续根据 store 填充
    // 在这里可以注册 CindyJS 的事件，比如点击对象
  })

  // 首次渲染
  syncStoreToCindy()
})

watch(
  () => store.elements,
  () => {
    syncStoreToCindy()
  },
  { deep: true }
)

function syncStoreToCindy() {
  // 1. 清空 CindyJS 当前几何对象（或根据 id 做增量更新）
  // 2. 遍历 store.elements，将每个元素转换成 CindyJS geometry 对象
}

function handleCindyClick(objId) {
  uiStore.setSelectedId(objId)  // 更新选中状态
}
```

---

### 3.3 Toolbar.vue

**职责**

* 向用户提供操作入口：

  * 创建点 / 线段 / 圆 / 模板（等边三角形、矩形等）
  * 切换工具（例如“选择模式”“创建模式”）
  * 触发“保存 / 加载”功能
  * 触发“清空画布”

**交互流程示例：创建点**

1. 用户在 Toolbar 中选择“创建点”
2. Toolbar 切换当前工具为 `tool = 'createPoint'` 存到 `uiStore`
3. 用户在 Canvas 中点击画布位置，Canvas 根据 `tool` 判断为“创建点”，计算坐标，调用 `geometryStore.addPoint(...)`
4. Store 更新，Canvas 重新渲染

---

### 3.4 PropertiesPanel.vue

**职责**

* 显示当前选中元素的属性（坐标、长度、角度、面积等）
* 支持用户编辑属性字段（例如修改点坐标表达式）

**属性展示逻辑**

1. 通过 `uiStore.selectedElementId` 在 `geometryStore` 中找到对应元素
2. 使用 `originalInput` 显示原始表达式（如 `sqrt(2)`）
3. 同时显示已计算出的数值（如 `1.414`）

**编辑流程示例：修改点坐标**

1. 用户在属性面板将 `x` 的输入框从 `sqrt(2)` 改为 `1`
2. 触发 `onChangeX(inputValue)`：

   * 尝试用 `math.evaluate` 解析；
   * 成功则更新 `element.x` 数值和 `originalXInput`；
   * 失败则显示错误消息，不更新 Store。
3. Store 更新 → Canvas 重绘 → 属性面板刷新。

---

## 4. 状态与数据模型设计

### 4.1 几何元素统一结构

在 Pinia 中，所有几何元素放在一个数组 `elements` 中，通过 `type` 区分：

```ts
type Point = {
  type: 'point'
  id: string
  label: string
  x: number
  y: number
  originalXInput: string
  originalYInput: string
}

type LineSegment = {
  type: 'lineSegment'
  id: string
  startPointId: string
  endPointId: string
  originalLengthInput?: string
  originalAngleInput?: string
}

type Circle = {
  type: 'circle'
  id: string
  centerPointId: string
  radius: number
  originalRadiusInput: string
}

type Polygon = {
  type: 'polygon'
  id: string
  vertexIds: string[]   // 按顺序存顶点
  kind: 'triangle' | 'rectangle' | 'other'
}

type GeometryElement = Point | LineSegment | Circle | Polygon
```

### 4.2 geometryStore 结构

```js
// /src/stores/geometry.ts 设计草稿
export const useGeometryStore = defineStore('geometry', () => {
  const elements = ref<GeometryElement[]>([])
  const labelCounter = ref(0)  // 用来生成 A, B, C...

  function generateLabel() {
    return String.fromCharCode('A'.charCodeAt(0) + (labelCounter.value++))
  }

  function addPointFromInput(inputX, inputY) {
    const x = math.evaluate(inputX)
    const y = math.evaluate(inputY)
    const label = generateLabel()

    elements.value.push({
      type: 'point',
      id: `point_${label}`,
      label,
      x, y,
      originalXInput: inputX,
      originalYInput: inputY
    })
  }

  function addLineByPoints(startId, endId) {
    elements.value.push({
      type: 'lineSegment',
      id: `line_${startId}_${endId}`,
      startPointId: startId,
      endPointId: endId
    })
  }

  function getElementById(id) {
    return elements.value.find(e => e.id === id) ?? null
  }

  function clearAll() {
    elements.value = []
    labelCounter.value = 0
  }

  return {
    elements,
    addPointFromInput,
    addLineByPoints,
    getElementById,
    clearAll
  }
})
```

---

### 4.3 uiStore 结构

```js
// /src/stores/ui.ts 设计草稿
export const useUiStore = defineStore('ui', () => {
  const currentTool = ref<'select' | 'createPoint' | 'createLine' | 'createCircle' | 'createTriangle'>('select')
  const selectedElementId = ref<string | null>(null)
  const isSaveDialogOpen = ref(false)
  const isLoadDialogOpen = ref(false)

  function setTool(tool) {
    currentTool.value = tool
  }

  function selectElement(id) {
    selectedElementId.value = id
  }

  function openSaveDialog() {
    isSaveDialogOpen.value = true
  }

  function closeSaveDialog() {
    isSaveDialogOpen.value = false
  }

  // 类似控制加载对话框...

  return {
    currentTool,
    selectedElementId,
    isSaveDialogOpen,
    isLoadDialogOpen,
    setTool,
    selectElement,
    openSaveDialog,
    closeSaveDialog
  }
})
```

---

## 5. 与 CindyJS 整合设计

### 5.1 初始化

* 在 `Canvas.vue` 的 `onMounted` 中创建 CindyJS 实例：

  * 指定 `canvasname`
  * 绑定容器 DOM
* 配置 `geometry: []`，后续用程序动态增删对象

### 5.2 从 Store 同步到 CindyJS

核心思想：**Store 是真源，CindyJS 是渲染器**。

伪代码流程：

```js
function syncStoreToCindy() {
  const cs = cindyInstance.value
  if (!cs) return

  // 1. 清理旧对象（简单实现可以全部清空，再重新 add）
  cs.resetGeometry()  // 假设有类似方法，实际需要查 CindyJS API

  // 2. 遍历 elements
  for (const el of store.elements) {
    if (el.type === 'point') {
      cs.addObject({
        name: el.id,
        type: 'Point',
        pos: [el.x, el.y]
      })
    } else if (el.type === 'lineSegment') {
      cs.addObject({
        name: el.id,
        type: 'Segment',
        args: [el.startPointId, el.endPointId]
      })
    }
    // circle, polygon 同理
  }
}
```

> 注：实际 API 名称要查 CindyJS 文档，此处为结构设计。

### 5.3 从 CindyJS 回传到 Store

* 注册 CindyJS 的点击/选中事件（例如在脚本里定义 `onMouseDown()`）
* 当用户点击对象时，通过 CindyJS 提供的对象 ID 调用 `uiStore.selectElement(id)`

---

## 6. 关键用例流程设计

### 6.1 创建点（FR1.1）

1. 用户在 Toolbar 中选择「创建点」
2. `uiStore.currentTool = 'createPoint'`
3. 用户在右侧输入框输入 `x = "sqrt(2)"`, `y = "pi/3"`
4. 点击「确认创建」，调用 `geometryStore.addPointFromInput(x, y)`
5. `addPointFromInput`：

   * 用 `math.evaluate` 解析表达式
   * 创建 `Point` 对象，填入 `x/y` 数值与 `originalXInput/originalYInput`
   * 推入 `elements` 数组
6. `elements` 变化 → `watch` 触发 → `syncStoreToCindy()` → 画布显示新点

### 6.2 创建线段（FR1.2）

**方式一：通过两点**

1. 用户在 Toolbar 选择「线段工具」
2. 在 Canvas 上依次点击两个已有的点
3. Canvas 内部检测点击目标为点，缓存 `startId` 和 `endId`
4. 调用 `geometryStore.addLineByPoints(startId, endId)`
5. 同步至 CindyJS，画布上出现线段

**方式二：起点 + 长度 + 角度（可作为进阶）**

1. 用户输入：起点标签（如 `A`），长度表达式（如 `2*sqrt(2)`），角度（如 `pi/4`）
2. Store 查找 `A` 对应的点坐标 `(x0, y0)`
3. 用 `math.evaluate` 计算长度和角度；
4. 得到 `(x1, y1)`，为终点坐标；
5. 自动创建终点点对象 + 线段对象。

### 6.3 保存与加载（FR3）

**保存**

1. 用户点击 Toolbar 中「保存」按钮
2. 弹出 `SaveLoadDialog`，输入保存名称 `name`
3. 调用：

```js
const payload = {
  name,
  version: '1.0',
  elements: store.elements
}
localStorage.setItem(`vg_${name}`, JSON.stringify(payload))
```

4. 成功后给出提示「保存成功」。

**加载**

1. 打开「加载」对话框
2. 枚举 localStorage 中所有 `vg_` 前缀的 key
3. 用户选择某个记录 → 读取 JSON：

```js
const payload = JSON.parse(localStorage.getItem(`vg_${name}`))
store.elements = payload.elements
```

4. `elements` 更新 → Canvas 重渲染。

---

## 7. 错误处理与校验设计

### 7.1 表达式解析错误

* 在调用 `math.evaluate` 时使用 `try...catch`
* 解析失败：

  * 不更新现有数据
  * 在 UI 上显示错误信息（例如「表达式无效，请检查是否有拼写错误」）

### 7.2 几何约束错误

* 创建线段时，如果找不到起点/终点 ID，则禁止创建，提示「起点/终点不存在」
* 创建圆时，如果中心点不存在或者半径为负数，禁止创建

### 7.3 保存/加载错误

* localStorage 已满：提示用户清理部分旧数据
* JSON 解析错误：提示「数据损坏，无法加载」

---

## 8. 可扩展性设计

为未来扩展预留的点：

1. **后端 API 迁移**

   * 当前保存/加载接口为 `localStorage`，数据结构与未来 REST API 对齐：

     * `POST /api/drawings` 接受 `{ name, version, elements }`
     * `GET /api/drawings/:id` 返回同结构对象
2. **复杂几何关系识别**

   * 可以在 Store 中增加 `relations` 数组，存储平行、垂直、共线等关系
   * 或在 Canvas 渲染前，基于 `elements` 动态计算关系
3. **用户系统与云存储**

   * 未来在 UI 中增加「登录」「云保存」入口
   * 前端只需将 `localStorage` 逻辑替换为调用后端 API

---