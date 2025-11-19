# Visualized Geometry 🌐

**参数化·可视化·几何学习工具（MVP）**

Visualized Geometry 是一个面向 **中学生** 的**平面几何可视化学习工具**。
主要特点：通过 **数学表达式输入（如 `sqrt(2)`、`pi/2`）** 创建精确的几何对象，并提供实时属性显示与关系标记（平行、垂直等）。

本项目基于 **Vue 3 + Vite** 前端技术栈，并使用 **CindyJS** 进行几何渲染。
MVP 阶段采用前后端分离设计，数据存储使用浏览器本地 localStorage（未来可平滑迁移后端 API）。

---

## 📘 目录

* [项目介绍](#项目介绍)
* [技术栈](#技术栈)
* [快速开始](#快速开始)
* [项目结构](#项目结构)
* [核心功能（MVP）](#核心功能mvp)
* [伪代码示例](#伪代码示例)
* [常见问题（FAQ）](#常见问题faq)
* [许可证](#许可证)

---

## 项目介绍

Visualized Geometry 旨在提供一个 **精确输入 + 实时反馈 + 代数友好呈现** 的几何教学体验。

🎯 **目标使用者：** 中学生、教师
🎯 **MVP 核心范围（FR1–FR3）：**

* **点 / 线段 / 圆 / 三角形 / 矩形** 的参数化创建
* 实时属性显示（代数优先，如显示 `√2` 而不是 `1.414`）
* 基本几何关系识别：平行、垂直、长度相等等
* 本地保存 / 加载（localStorage）

❌ 当前不包含：自由拖拽创建、用户登录、云同步、多用户协作等功能。

---

## 技术栈

| 类别     | 技术               | 用途                    |
| ------ | ---------------- | --------------------- |
| 前端框架   | **Vue.js 3**     | 组件化 UI、响应式数据          |
| 构建工具   | **Vite**         | 开发服务器 + 打包            |
| 状态管理   | **Pinia**        | 统一管理点/线/图形数据          |
| 几何渲染   | **CindyJS**      | 绘制点线圆、实时几何计算          |
| 数学解析   | **math.js**      | 将 `sqrt(2)` → 数值，解析输入 |
| 数学公式渲染 | **KaTeX**        | 在属性面板渲染代数表达式          |
| 本地存储   | **localStorage** | MVP 保存/加载图形 JSON      |

---

## 快速开始

### 推荐 IDE

* **VS Code** + 官方 Vue 插件（Vue (Official)）
  ⚠️ 建议禁用旧插件 Vetur。

### 推荐浏览器

* Chrome / Edge / Brave（使用 Vue DevTools）
* Firefox（使用 Vue DevTools 插件）

---

## Project Setup（来自 Vue 默认 README，已保留）

```sh
npm install
```

### 开发环境启动（热重载）

```sh
npm run dev
```

### 生产构建

```sh
npm run build
```

---

## 项目结构

```
visualized-geometry/
├── docs/                 # 文档（需求、设计、前端、后端、测试）
├── public/
│   └── cindy/            # CindyJS core 文件放这里
├── src/
│   ├── components/       # Canvas、工具栏、属性面板等
│   ├── stores/           # Pinia 状态（点/线段/圆）
│   ├── views/
│   └── App.vue
└── README.md             # 你正在看的文件
```

---

## 核心功能（MVP）

### ✔ FR1 图形创建

* 输入表达式创建 **点（Point）** ×
  示例：x = `sqrt(2)`，y = `pi/3`
* 创建 **线段**（通过两点或 *起点+长度+角度*）
* 创建 **圆**（圆心+半径）
* 模板创建三角形、矩形

### ✔ FR2 属性与关系可视化

* 点：显示代数坐标
* 线段：长度、方向角
* 圆：半径、面积
* 三角形、矩形：边长、角度、面积
* 自动识别 **平行 ||、垂直 ⟂、相等 ==**

### ✔ FR3 保存 / 加载（localStorage）

* 保存 JSON
* 从本地选择记录并恢复画布

---

## 伪代码示例

### 📌 Pinia：添加点（带原始输入 originalInput）

```js
// stores/geometry.js
const addPoint = (inputX, inputY) => {
  const x = math.evaluate(inputX)
  const y = math.evaluate(inputY)

  points.value.push({
    id: `point_${label.value}`,
    label: label.value,
    x, y,
    originalXInput: inputX,
    originalYInput: inputY
  })

  // 渲染至 CindyJS
  cinderella.addObject({
    type: "Point",
    label: label.value,
    coords: [x, y, 1]
  })

  label.value = nextLabel(label.value)
}
```

### 📌 本地保存

```js
localStorage.setItem("vg_save_" + name, JSON.stringify(elements))
```

### 📌 本地加载

```js
const data = JSON.parse(localStorage.getItem("vg_save_" + name))
restoreToCanvas(data)
```

---

## 常见问题（FAQ）

### ❓ npm 安装很慢？

使用国内镜像：

```sh
npm config set registry https://registry.npmmirror.com
```

### ❓ 浏览器里 CindyJS 加载失败？

请确认：

```
public/cindy/core.js
public/cindy/Cindy.js
```

均已正确放置，并在 index.html 中加载路径一致。

### ❓ 浏览器兼容性？

支持最新的 Chrome / Edge / Firefox（NFR4）。

---

## 许可证

**MIT License**

---