# 2025-12-31 组合属性面板与派生关系强化

## 背景
- 你要求“组合图形属性面板增强：边长/周长/面积/内角、关键关系提示、模板参数可复制/导出，Canvas 高亮保持；关系写回 relations，来源 deterministic-composite”。
- 现有属性面板对组合只展示 templateKey/children，缺少数值与关系分区，无法区分关系来源。
- 需要保证点/线/圆/组合的属性卡片结构一致，便于后续 AI 导出与 UI 展示。

## 实现
- 核心属性：`computeCompositeProperties` 增加顺时针顶点序、内角集合、边长/周长/面积；引入带符号面积、无向边 key 辅助函数。
- 关系元数据：`RelationPrimitive` 与 `createRelation` 支持 `source`/`compositeId`/`meta`，新增 `RelationSource` 类型，保持手动/AI/模板/确定性来源可区分。
- Store 写回：`recomputeDeterministicRelations` 保留非 deterministic 关系，同时对全局与每个组合子场景各跑一次检测；组合内结果标记 `source: deterministic-composite` 并附 `compositeId`，按 relation key 去重。
- UI：`PropertiesPanelBasic` 的组合分区重构为“数值卡片 + 关系卡片 + 操作卡片”，展示边长列表、顺时针内角及总和、周长/面积、组合派生关系；模板参数可复制，组合摘要（含边/角）可复制 JSON；children 按钮保留跳转；复制结果有反馈。
- 类型/创建：手动与 AI 写入关系时使用 typed source；引入 CompositeShape 类型便于组合子场景。
- 可视化：保持 Canvas 组合描边/选中高亮逻辑，未删任何旧功能。

## 验证
- 自动：`npm test`（vitest 全量，19/19 通过）。
- 发现并记录：尝试使用 `--runInBand` 触发 Vitest `Unknown option --runInBand`，已改用默认并行模式执行；无残留失败。

## 用户参与与问题
- 你多次提醒不要“卡住”并要求先跑通测试再提交；你明确要求同步文档并如实记录好的/坏的情况。
- 你要求保持功能不删减，已保留原有 children 跳转、删除、保存等行为。

## 风险与后续
- 内角/面积依赖 children 线段顺序形成的多边形；若 future 允许非环状 children，需要专门的排序/验证。
- deterministic-composite 关系目前仅覆盖线段/点层面的平行/垂直/等长/共线/共点；可扩展到圆相关关系或多边形特定性质（等腰、等边标记）。
- 组合角度显示不区分凹角，若存在自交多边形需额外处理。

## 变更文件
- 核心：src/core/geometry/{types.ts,relation.ts,properties.ts}
- Store：src/stores/geometry.ts
- UI：src/ui/panels/PropertiesPanelBasic.vue
- Canvas：src/canvas/renderer/drawComposite.ts（保持描边/选中高亮）
- 测试：tests/{properties.spec.ts,composite.spec.ts}
