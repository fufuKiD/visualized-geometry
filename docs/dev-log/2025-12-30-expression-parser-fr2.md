# Dev Log – 表达式解析安全改造（FR2）

> 日期：2025-12-30  
> 项目：Visualized Geometry v2  
> 范围：FR2 表达式解析、安全性

---

## 0. 背景与目标

原实现使用 `new Function` + `with(scope)` 方式求值，存在安全与合规风险，也与需求文档“禁止 eval/new Function”冲突。目标：

- 提供安全、可控的解析与求值链路，覆盖 FR2 所需的四则运算、pi/e、sqrt 等函数。
- 明确允许/禁止的语法，出现非法输入时给出可读错误。
- 统一 UI 输入与核心解析器，减少双轨逻辑。
- 保留已有功能，不删减需求。

---

## 1. 方案设计

- 解析引擎：改用 `mathjs` 解析 AST，并进行节点级 allowlist 校验。
- 允许函数：sqrt/sin/cos/tan/abs/max/min/pow/log/exp/floor/ceil/round。
- 允许常量：pi、e（在 scope 注入）。
- 禁止内容：赋值、访问器、未在 allowlist 的函数、非法标识符、非数值求值结果（NaN/Infinity）。
- 求值：编译 AST 后在受控 scope 中执行，仅传入数值上下文与上述函数，结果必须为有限数值。

---

## 2. 实施

- core：在 [src/core/expression/expression.ts](src/core/expression/expression.ts) 重写解析与校验，移除 `new Function`。
- store：在 [src/stores/geometry.ts](src/stores/geometry.ts) 将点/圆输入解析切换为统一的 `parseExpression`，错误信息透传到 UI。
- 测试：在 [tests/expression.spec.ts](tests/expression.spec.ts) 新增“禁止函数/赋值”用例，覆盖非法路径。

---

## 3. 验收要点

- 支持：四则运算、括号、^ 幂、pi/e、sqrt 及允许的数学函数；上下文变量可参与求值。
- 错误提示：空表达式、非法字符/函数、语法错误、非数值结果都会抛出 `ExpressionError`，UI 可显示 message。
- 安全性：无 `eval`/`new Function`，AST 逐节点校验，求值 scope 受控。

---

## 4. 手动验证

- 输入 `sqrt(2) * pi` → 正常求值。
- 输入 `alert(1)`、`x = 1` → 报 `表达式包含不支持的语法/函数`。
- 输入空串、`1 +`、`0/0` → 报错，不崩溃。

---

## 5. 后续工作

- 如需支持更多函数（如 atan/asin/acos），应先扩充 allowlist，再补测试与文档。
- UI 提示可增加更友好的错误消息展示（当前透传 message）。
- 若后端也解析表达式，需保持与前端 allowlist/常量的一致性。

---

## 6. 相关文件

- [src/core/expression/expression.ts](src/core/expression/expression.ts)
- [src/stores/geometry.ts](src/stores/geometry.ts)
- [tests/expression.spec.ts](tests/expression.spec.ts)
