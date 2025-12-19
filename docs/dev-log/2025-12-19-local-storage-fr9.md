# Dev Log – 本地存储与导入导出（FR9）

> 日期：2025-12-19
> 项目：Visualized Geometry v2
> 作者：fufuproxy + ChatGPT（GPT-5.2 Thinking）

---

## 0. 协作方式与范围说明

本 dev-log 记录 **FR9：本地存储（Local Storage）与分享/恢复能力** 的实现过程，覆盖以下内容：

* **FR9.1** 本地保存/加载：scene + viewState + UI state（统一由 store 管理）
* **FR9.2** 刷新自动恢复：优先恢复 lastOpened，否则恢复最新一条
* **FR9.3** 导出/导入 JSON：分享/备份（带 version + exportedAt）
* **FR9.4** 兼容旧存档：缺失 ui 时推导 counters，避免后续 id/label 冲突
* **FR9.5** 测试回归：PropertiesPanelBasic 引入 file input 后的 Vitest 报错修复与选择器稳定化

实现范围限定在 **前端离线可恢复闭环**：

* 本轮只做浏览器本地存储，不接云端账号系统；
* 不做多端同步/协作；
* 导入 JSON 采取“尽量导入 + 最小校验 + 兼容兜底”，不引入复杂迁移框架。

协作方式延续结对编程：

* 我（fufuproxy）负责：

  * 将文件按“整文件替换”方式落地到工程；
  * 页面手动验证：保存 → 刷新 → 自动恢复；导出 → 导入 → 再保存；
  * 跑通 Vitest 并修复测试用例；
  * 产出本 dev-log 文档并更新 tasks-v2.md 勾选项。
* ChatGPT 负责：

  * 设计 FR9 的存档结构与版本字段；
  * 设计 store API 作为唯一入口（UI 不直接碰 localStorage）；
  * 给出 lastOpened/最新恢复策略与失败回退；
  * 给出兼容旧存档的 counters 推导方案与测试修复建议。

---

## 1. FR9 的目标与边界

### 1.1 目标

FR9 的总体目标是让几何编辑具备**可持续工作流**：

* 用户能将当前 scene 保存为本地存档，之后随时加载继续编辑；
* 刷新页面后能自动恢复到“上次打开/保存”的场景（或最新存档）；
* 支持导出 JSON 作为分享/备份格式；
* 支持导入 JSON 并继续编辑（并提醒用户保存生成可恢复存档）；
* 存档结构要包含必要 UI 状态，确保恢复后体验一致（工具、选中、计数器等）。

### 1.2 明确不做的事情（本阶段边界）

* 不做云同步/账号登录；
* 不做复杂 schema 迁移系统（先靠版本号 + 兼容逻辑兜底）；
* 不做严格安全校验（导入仅做最小结构检查，避免 UI 崩溃）。

---

## 2. 核心结构与文件

FR9 主要涉及：storage 封装、store glue、面板 UI 与测试回归。

```text
src/
  storage/
    sceneStorage.ts           // put/get/list/delete：存档读写封装
    types.ts                  // SaveIndexEntryV1 / PersistedViewStateV1 等结构类型
  stores/
    geometry.ts               // save/load/auto-restore/export/import + lastOpened 状态
  ui/
    panels/
      PropertiesPanelBasic.vue // 在不删旧功能的前提下合并 Saves + Import/Export
tests/
  PropertiesPanelBasic.spec.ts // UI 回归：file input 引起的测试失败修复
```

说明：

* `geometry.ts` 是存档与导入导出的唯一入口（UI 不直接操作 localStorage）。
* `PropertiesPanelBasic.vue` 在现有“属性/编辑/相关关系”基础上新增 Saves 区块，保持旧功能完整。

---

## 3. 存档设计：保存什么、为什么（FR9.1）

### 3.1 保存 payload 结构

为了保证“恢复后继续编辑体验一致”，存档 payload 保存三类信息：

1. `scene`：完整几何数据（points/segments/circles/relations/composites）
2. `view`：视图状态（center/zoom）
3. `ui`：编辑器 UI 状态（继续编辑必须要的元数据）

* `nextIdCounter`：生成 P_# / S_# / C_# 等 id 的计数器
* `nextLabelIndex`：点 label（A,B,C...）索引
* `currentTool`：当前工具（point/segment/circle）
* `selectedId`：当前选中对象（便于恢复“正在编辑哪个图元”）

这样存档恢复后不会出现：

* 新建对象撞 id；
* label 重复；
* 视角突然跳回默认；
* 工具状态不一致。

### 3.2 index 列表结构

`sceneStorage.list()` 返回 `SaveIndexEntryV1[]`（含 id/name/updatedAt），用于：

* 面板展示存档列表；
* “最新一条”回退策略。

---

## 4. Store 实现：save/load（FR9.1）

### 4.1 saveToLocal(name?)

在 `geometry.ts` 中实现 `saveToLocal(name?)`：

* 从 `useViewStore()` 读取 center/zoom；
* 组装 payload：`scene + view + ui`；
* 调用 `sceneStorage.put({ name, payload })`；
* 保存成功后：

  * 写入 `lastOpenedId`（供 UI 标记“● 当前”）
  * 同步写入 `LAST_OPENED_KEY`（用于刷新自动恢复）。

### 4.2 loadFromLocal(id)

加载逻辑确保“恢复后状态干净且一致”：

* 恢复 `scene`
* 恢复 `ui`（兼容旧存档：缺失则推导 counters）
* 清理 AI 状态（避免旧 aiResult 与新场景不一致）
* 刷新 deterministic relations（保留 manual/ai 关系，避免覆盖）
* 恢复 `view` 到 viewStore
* 更新 lastOpened（写回 localStorage + store.lastOpenedId）
* bumpSceneRevision 触发 UI 刷新

---

## 5. 自动恢复（FR9.2）

### 5.1 lastOpened 优先

实现 `loadLastOpenedOrLatest()`：

* 优先从 localStorage 读取 `LAST_OPENED_KEY`

  * 若存在 → `loadFromLocal(last)`
  * 若失败（存档被删/损坏）→ 清理 key，回退到 latest
* latest 回退：对 list 按 updatedAt 排序，取最新一条加载
* 全部为空则返回 “暂无可恢复的存档”

### 5.2 为什么要 lastOpened 而不是只用 latest

只用 latest 会在以下场景不符合直觉：

* 用户刚刚“加载了一个旧存档”但没有保存：latest 仍是别的存档
* 用户希望刷新回到“刚刚打开的那个”，而不是“更新时间最新的那个”

因此 lastOpened 是体验上的关键补强。

---

## 6. 导出/导入 JSON（FR9.3）

### 6.1 exportToJson(pretty)

导出结构包含：

* `version: "VG_SCENE_EXPORT_V1"`
* `exportedAt: ISO string`
* `scene`
* `view`
* `ui`

UI 点击“导出 JSON”：

* 生成带时间戳的文件名（vg-scene-YYYYMMDD-HHMMSS.json）
* Blob 下载
* 给出成功提示

### 6.2 importFromJson(jsonText)

导入策略偏“实用可用”：

* `JSON.parse`
* 只要存在 `scene` 对象就尽量导入
* `ui/view` 缺失则做兼容处理（推导 counters、默认 view）
* 清理 AI、刷新 deterministic
* 返回 ok/message 给 UI 反馈

并在 UI 提示：

* 导入后若想“刷新还能恢复”，需要再点一次保存生成存档（导入不自动写入 storage 索引）。

---

## 7. 兼容性与稳定性（FR9.4）

### 7.1 缺 ui 的旧存档：推导 counters

为避免后续新建对象撞 id/label：

* 扫描所有字典 key（points/segments/circles/relations/composites），取形如 `_(\d+)` 的最大数字 + 1 → `nextIdCounter`
* 用点数量近似推导 `nextLabelIndex`

### 7.2 导入数值容错

导入时对 center/zoom 等字段使用 `Number()` + `isFinite` 检查：

* 非法值回退到合理默认（center=0, zoom=1）
* 避免 UI 出现 NaN 导致渲染/交互异常。

---

## 8. UI：在不删旧功能前提下合并 Saves（FR9.1–FR9.3）

`PropertiesPanelBasic.vue` 本轮的关键约束是：

> **必须保留旧版属性面板的所有能力**，在其基础上新增 FR9 的 Saves + Import/Export。

最终面板包含：

* 旧能力保留：

  * 创建点（表达式）
  * 点属性查看与表达式编辑（错误提示）
  * 线段/圆属性计算展示
  * 删除选中对象
  * “相关关系”列表（FR7.2）
* 新增 FR9：

  * Saves 列表 + 刷新
  * 保存（带 name）
  * 加载 / 删除存档
  * 新建空白
  * 导出 JSON / 导入 JSON（file input）

---

## 9. 测试：回归与修复（FR9.5）

### 9.1 问题现象

引入导入功能后新增 `<input type="file">`，Vitest 中如果对 file input 使用 `setValue("xxx")` 会触发浏览器限制：

* `InvalidStateError: This input element accepts a filename...`

同时 FR9 新增了 saveName 输入框，导致 UI 上 input 数量变化，旧测试中基于 `findAll("input")[2]` 的索引方式会“指到错误的输入框”，从而：

* 编辑点表达式并未真正生效
* 期望出现的 “解析失败” 文本也不会出现
* 测试断言失败（你遇到的就是这一类）。

### 9.2 修复策略

对 `tests/PropertiesPanelBasic.spec.ts` 做稳定化：

* 避免通过 input 索引定位编辑框；
* 显式排除 `input[type="file"]`；
* 按特征筛选“编辑区”输入框（例如：无 placeholder、且位于“编辑（表达式）”区域等）。

最终结果：**81/81 全绿通过**，FR9 引入 UI 改动后测试可回归。

---

## 10. 当前完成度与后续计划

### 10.1 FR9 完成度（tasks-v2.md）

根据 FR9 目标：

* ✅ 本地保存/加载（scene + view + ui）
* ✅ 刷新自动恢复（lastOpened / latest fallback）
* ✅ 导出/导入 JSON（version + exportedAt）
* ✅ 兼容旧存档（推导 counters + 数值容错）
* ✅ 测试回归修复（file input / 选择器稳定）

FR9 可在 v2.0 中收口。

### 10.2 后续增强建议（不属于本轮）

* 导入 JSON 的更严格 schema 校验（zod）
* Saves 列表搜索/重命名
* 大场景时存储改用 IndexedDB（仍是前端离线）

---

## 11. 命名与文件组织建议

* 建议文件命名：
  `docs/dev-log/2025-12-19-storage-fr9.md`

* 对应任务文档 `tasks-v2.md` 建议更新为：

  * FR9：

    * `[x] 本地保存/加载：scene + view + ui`
    * `[x] 刷新自动恢复：lastOpened + latest fallback`
    * `[x] 导出/导入 JSON：分享/备份闭环`
    * `[x] 兼容旧存档：推导 counters 防止冲突`
    * `[x] 测试回归：修复 file input 引起的 Vitest 失败，稳定选择器`

至此，FR9 在 v2.0 以“离线可恢复 + 可分享导入导出 + 可回归测试”的形式完成收口。

---