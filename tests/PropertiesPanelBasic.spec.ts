// tests/PropertiesPanel.spec.ts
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

  it("can create a point from expression inputs and selects it", async () => {
    const { wrapper, store } = mountPanel();
    store.clearAll();
    await nextTick();

    const xInput = wrapper.find('input[placeholder^="e.g. 1/2"]');
    const yInput = wrapper.find('input[placeholder^="e.g. 0, -1"]');

    await xInput.setValue("1");
    await yInput.setValue("2");

    await findButton(wrapper, "创建点").trigger("click");
    await nextTick();

    expect(store.selectedId).toBeTruthy();
    const id = store.selectedId!;
    expect(store.scene.points[id]).toBeTruthy();

    expect(wrapper.text()).toContain(id);
    expect(wrapper.text()).toContain("点");
  });

  it("can edit a selected point; shows error on invalid expression", async () => {
    const { wrapper, store } = mountPanel();
    store.clearAll();

    const res = store.addPointFromInput("0", "0");
    expect(res.ok).toBe(true);
    store.setSelectedId(res.pointId!);
    await nextTick();

    // 2 个创建输入框 + 2 个编辑输入框（选中点时出现）
    const inputs = wrapper.findAll("input");
    expect(inputs.length).toBeGreaterThanOrEqual(4);

    const editX = inputs[2];
    const editY = inputs[3];

    await editX.setValue("abc"); // invalid
    await editY.setValue("0");
    await findButton(wrapper, "应用").trigger("click");
    await nextTick();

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

  it("shows related relations for selected entity and can click to select the relation", async () => {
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
