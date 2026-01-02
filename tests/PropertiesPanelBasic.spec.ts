// tests/PropertiesPanelBasic.spec.ts
import { describe, it, expect, beforeEach } from "vitest";
import { mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { nextTick } from "vue";

import PropertiesPanel from "@/ui/panels/PropertiesPanelBasic.vue";
import { useGeometryStore } from "@/stores/geometry";

function mountPanel() {
  const pinia = createPinia();
  setActivePinia(pinia);

  const wrapper = mount(PropertiesPanel, {
    global: { plugins: [pinia] },
  });

  const store = useGeometryStore();
  return { wrapper, store };
}

function findButton(wrapper: any, text: string) {
  const btn = wrapper.findAll("button").find((b: any) => b.text().includes(text));
  if (!btn) throw new Error(`Button not found: ${text}`);
  return btn;
}

function findEditInputs(wrapper: any) {
  // ✅ 编辑点的两个输入框（editX/editY）特点：
  // - type 不是 file
  // - 使用 font-mono 样式（区分于重命名输入框）
  return wrapper
    .findAll("input")
    .filter((i: any) => (i.attributes("type") ?? "text") !== "file")
    .filter((i: any) => i.classes().includes("font-mono"));
}

describe("PropertiesPanel", () => {
  beforeEach(() => {
    const pinia = createPinia();
    setActivePinia(pinia);
  });

  it("shows empty-state when nothing selected; delete disabled", async () => {
    const { wrapper, store } = mountPanel();
    store.clearAll();
    await nextTick();

    expect(wrapper.text()).toContain("未选中对象");
    const delBtn = findButton(wrapper, "删除");
    expect(delBtn.attributes("disabled")).toBeDefined();
  });

  it("can edit a selected point; shows error on invalid expression", async () => {
    const { wrapper, store } = mountPanel();
    store.clearAll();
    await nextTick();

    const res = store.addPointFromInput("0", "0");
    expect(res.ok).toBe(true);
    store.setSelectedId(res.pointId!);
    await nextTick();

    // ✅ 不再用 inputs[2]/[3] 这种脆弱索引，而是锁定“无 placeholder 的编辑输入框”
    const editInputs = findEditInputs(wrapper);
    expect(editInputs.length).toBeGreaterThanOrEqual(2);

    const editX = editInputs[0];
    const editY = editInputs[1];

    await editX.setValue("abc"); // invalid
    await editY.setValue("0");
    await findButton(wrapper, "应用").trigger("click");
    await nextTick();

    // updatePointFromExpr 的错误信息包含 "x 坐标解析失败：..."
    expect(wrapper.text()).toContain("解析失败");

    // Fix it and apply
    await editX.setValue("3");
    await editY.setValue("4");
    await findButton(wrapper, "应用").trigger("click");
    await nextTick();

    const p = store.scene.points[store.selectedId!];
    expect(p.x).toBeCloseTo(3, 6);
    expect(p.y).toBeCloseTo(4, 6);
  });

  it("can delete selected element and clears selection", async () => {
    const { wrapper, store } = mountPanel();
    store.clearAll();

    const res = store.addPointFromInput("1", "1");
    store.setSelectedId(res.pointId!);
    await nextTick();

    const id = store.selectedId!;
    expect(store.scene.points[id]).toBeTruthy();

    await findButton(wrapper, "删除").trigger("click");
    await nextTick();

    expect(store.selectedId).toBe(null);
    expect(store.scene.points[id]).toBeFalsy();
    expect(wrapper.text()).toContain("未选中对象");
  });

  it("shows related relations in 关系 tab and can click to select", async () => {
    const { wrapper, store } = mountPanel();
    store.clearAll();

    const pRes = store.addPointFromInput("0", "0");
    const pid = pRes.pointId!;
    store.setSelectedId(pid);

    // 注入一个 relation，让它出现在“相关关系”
    const rid = "R_test_1";
    store.scene.relations[rid] = {
      id: rid,
      type: "relation",
      relationType: "parallel",
      entityIds: [pid],
    } as any;

    await nextTick();

    // 切换到“关系”标签
    await findButton(wrapper, "关系").trigger("click");
    await nextTick();

    expect(wrapper.text()).toContain("相关关系");
    expect(wrapper.text()).toContain("平行");

    // 点“相关关系”里的那一项（优先按 rid 命中）
    const relBtn =
      wrapper.findAll("button").find((b: any) => b.text().includes(rid)) ??
      wrapper.findAll("button").find((b: any) => b.text().includes("平行"));

    if (!relBtn) throw new Error("Related relation button not found");

    await relBtn.trigger("click");
    await nextTick();

    expect(store.selectedId).toBe(rid);
    expect(wrapper.text()).toContain("关系");
    expect(wrapper.text()).toContain("参与实体");
  });
});
