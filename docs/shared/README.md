# Visualized Geometry

**Visualized Geometry** 是一个面向中学生与教师的几何可视化与推理工具，旨在帮助学生直观理解几何图形、属性和几何关系。项目基于 **Vue 3** 与 **TypeScript** 架构，使用原生 **Canvas** 进行几何绘制，并集成 AI 推理模块，提供几何推理与属性计算。

---

## 📂 项目结构

```
/docs
  /backend        # 后端设计与实现
  /frontend       # 前端设计与实现
  /shared         # 共享的设计文档与项目说明
    design.md     # 项目设计文档
    README.md     # 项目首页说明
    requirements.md # 需求文档
    tasks.md       # 任务拆分文档
  /testing        # 测试文档与报告
```

---

## 🚀 项目目标

* **几何图形创建与编辑**：支持点、线段、圆等几何对象的绘制、编辑和交互。
* **几何属性计算与推导**：通过 AI 模型，自动推导图形的属性，如长度、角度、面积等。
* **几何关系推导**：推理图形间的几何关系，如平行、垂直、相等等，并给出推理过程和代数表达式。
* **响应式设计**：采用 **Tailwind CSS** 构建简洁且响应式的用户界面，确保在不同设备上均能流畅使用。

---

## 🛠️ 技术栈

* **前端框架**：Vue 3 + Composition API + TypeScript
* **状态管理**：Pinia
* **UI框架**：Tailwind CSS
* **构建工具**：Vite
* **数学解析**：自定义安全的数学表达式解析器
* **AI 模型**：集成推理模型，计算几何属性并推导几何关系

---

## 🔧 安装与运行

### 1. 克隆项目

```bash
git clone https://github.com/your-username/visualized-geometry.git
cd visualized-geometry
```

### 2. 安装依赖

确保你已经安装了 [Node.js](https://nodejs.org/)（推荐使用 LTS 版本）。

```bash
npm install
```

### 3. 启动开发服务器

```bash
npm run dev
```

打开浏览器并访问 `http://localhost:3000` 查看项目。

### 4. 构建项目

```bash
npm run build
```

该命令将构建项目并输出到 `dist/` 目录，适用于生产环境部署。

---

## 💡 使用说明

1. **创建几何图形**：

   * 在画布上点击以创建点、线段、圆等几何图形。
   * 也可以输入数学表达式（如 `sqrt(2)`）来创建点和圆。

2. **查看几何属性**：

   * 点击图形，右侧属性面板将显示其属性（如坐标、长度、角度等）。

3. **推导几何关系**：

   * 通过 AI 模型自动推导几何图形之间的关系（如平行、垂直、相等等），并显示推理过程。

4. **保存与加载**：

   * 可将当前场景保存至浏览器本地存储，便于后续加载与编辑。

---

## 🧪 测试

项目使用 **Vitest** 进行单元测试与集成测试。运行以下命令执行测试：

```bash
npm run test
```

测试文件位于：

* **/tests/unit-tests**：单元测试
* **/tests/integration-tests**：集成测试

---

## 🌱 贡献

我们欢迎所有贡献！以下是如何参与：

1. Fork 这个仓库。
2. 创建一个新的功能分支（`git checkout -b feature-branch`）。
3. 提交你的改动（`git commit -am 'Add new feature'`）。
4. 推送到分支（`git push origin feature-branch`）。
5. 提交 Pull Request。

---

## 📜 许可证

该项目使用 [MIT 许可证](LICENSE)，请随意使用和修改。

---

## 📣 致谢

感谢以下开源项目：

* [Vue 3](https://vuejs.org/)
* [Tailwind CSS](https://tailwindcss.com/)
* [KaTeX](https://katex.org/)
* [Vite](https://vitejs.dev/)
* [Pinia](https://pinia.vuejs.org/)

---