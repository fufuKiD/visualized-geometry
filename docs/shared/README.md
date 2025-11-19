# Visualized Geometry 文档中心（Docs Hub）

本文件作为 **项目文档首页**，用于统一管理：

* 需求文档（FR / NFR）
* 设计文档
* 前端 / 后端开发说明
* 测试文档
* 任务拆分与进度跟踪

适用对象：**开发者、测试人员、项目管理者**。

---

## 📘 目录

* [1. 文档结构](#1-文档结构)
* [2. 需求总览（FR / NFR）](#2-需求总览fr--nfr)
* [3. 用户故事](#3-用户故事)
* [4. 系统设计概要](#4-系统设计概要)
* [5. 数据模型（MVP）](#5-数据模型mvp)
* [6. Gantt 任务计划（MVP）](#6-gantt-任务计划mvp)
* [7. 文件与后端 API 契约](#7-文件与后端-api-契约)
* [8. 测试文档入口](#8-测试文档入口)

---

# 1. 文档结构

项目整体文档目录结构如下：

```
docs/
├── shared/
│   ├── README.md            # 文档中心（你正在看）
│   ├── requirements.md      # 需求文档（PRD）
│   ├── design.md            # 设计文档
│   ├── tasks.md             # 任务拆分与排期
│   └── api-contract.md      # 后端 API 契约（概念版）
├── frontend/
│   ├── architecture.md      # 前端架构（组件、状态管理、数据流）
│   ├── canvas-flow.md       # Canvas 与 CindyJS 通信机制
│   └── ui-ux.md             # UI/UX 说明
├── backend/
│   ├── environment.md       # 环境配置（未来后端）
│   └── schema.md            # 数据库 schema（预留）
└── testing/
    ├── test-plan.md         # 测试计划
    ├── test-cases.md        # 测试用例
    └── bug-report-template.md
```

---

# 2. 需求总览（FR / NFR）

## 功能性需求（Functional Requirements）

| 编号        | 名称      | 描述                     | 状态   |
| --------- | ------- | ---------------------- | ---- |
| **FR1.1** | 点创建     | 输入表达式创建点（x、y）          | TODO |
| **FR1.2** | 线段创建    | 通过两点 / 起点+长度+角度        | TODO |
| **FR1.3** | 圆创建     | 圆心+半径（支持表达式）           | TODO |
| **FR1.4** | 模板图形    | 三角形、矩形（含等边、正方形）        | TODO |
| **FR1.5** | 图形编辑    | 选择 / 修改参数（非自由拖拽）       | TODO |
| **FR1.6** | 图形移动/删除 | 整体移动、删除图形              | TODO |
| **FR2.1** | 属性显示    | 长度/角度/面积，代数友好表示        | TODO |
| **FR2.2** | 几何关系识别  | 平行/垂直/相等/共线等           | TODO |
| **FR3.1** | 保存      | localStorage 保存图形 JSON | TODO |
| **FR3.2** | 加载      | localStorage 加载图形 JSON | TODO |

---

## 非功能性需求（NFR）

| 编号       | 描述                         |
| -------- | -------------------------- |
| **NFR1** | 操作需实时响应（毫秒级）               |
| **NFR2** | 代数表示保持精确（sqrt、pi）          |
| **NFR3** | UI 简洁、中学生可快速理解             |
| **NFR4** | 浏览器兼容（Chrome/Edge/Firefox） |
| **NFR5** | 代码可维护、可扩展                  |
| **NFR6** | 可平滑迁移后端                    |

---

# 3. 用户故事

* **作为学生**，我希望通过输入表达式创建点（如 `sqrt(2)`、`pi/2`），避免绘制不准。
* **作为学生**，我希望系统显示代数属性（如角度 `π/3`），用于验证几何定理。
* **作为学生**，我希望看到图形间的关系（平行、垂直、等长）。
* **作为学生**，我希望能够保存当前作业，第二天继续学习。
* **作为教师**，我希望学生可以观察几何问题的多种变化。

---

# 4. 系统设计概要

## 前端架构（概要版）

```mermaid
flowchart TD
UI[界面组件<br>Vue 3] --> Store[Pinia 状态管理]
Canvas[CindyJS Canvas] --> Store
Store --> Canvas
Store --> UI
```

### 数据流核心思想

* **用户输入表达式 → math.js 解析为数值 → 存入 Pinia → 渲染到 Canvas（CindyJS）**
* **每个元素保留 originalInput（如 "sqrt(2)"）用于代数展示**

---

# 5. 数据模型（MVP）

以下为保存/加载使用的 JSON 数据结构（与未来 API 契约兼容）：

```json
[
  {
    "type": "point",
    "id": "point_A",
    "label": "A",
    "x": 1.414,
    "y": 1.047,
    "originalXInput": "sqrt(2)",
    "originalYInput": "pi/3"
  },
  {
    "type": "lineSegment",
    "id": "line_AB",
    "startPointId": "point_A",
    "endPointId": "point_B",
    "originalLengthInput": "2*sqrt(2)"
  }
]
```

---

# 6. Gantt 任务计划（MVP）

> 以 4 周为周期（你的项目进度可按需修改）

| 周          | 任务内容                 | 状态  |
| ---------- | -------------------- | --- |
| **Week 1** | 环境搭建、文档、FR1.1 点创建    | 进行中 |
| **Week 2** | 线段/圆/模板图形（FR1.2–1.4） | 未开始 |
| **Week 3** | 属性系统 + 关系识别（FR2）     | 未开始 |
| **Week 4** | 保存/加载（FR3），整合、测试     | 未开始 |

---

# 7. 文件与后端 API 契约

虽然 MVP 不接入后端，但前端保存逻辑需遵循未来 API 格式：

## 保存（POST /api/drawings）——概念版

```json
{
  "name": "my-geometry",
  "data": [ /* 图形数组 */ ],
  "version": "1.0"
}
```

## 加载（GET /api/drawings/{id}）

```json
{
  "name": "my-geometry",
  "data": [ /* 图形数组 */ ],
  "version": "1.0",
  "lastModified": "2025-11-19T10:30:00Z"
}
```

---

# 8. 测试文档入口

测试文档位于 `docs/testing/`：

* **test-plan.md**：总体测试策略
* **test-cases.md**：单元/集成/手工测试用例
* **bug-report-template.md**：缺陷报告模板

---