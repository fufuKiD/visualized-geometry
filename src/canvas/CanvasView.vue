<template>
  <canvas
    ref="canvasRef"
    style="width:100%;height:100%;"
    @pointerdown="onPointerDown"
    @pointermove="onPointerMove"
    @pointerup="onPointerUp"
    @pointerleave="onPointerUp"
    @pointercancel="onPointerUp"
  ></canvas>
</template>

<script setup lang="ts">
import {
  ref,
  onMounted,
  onBeforeUnmount,
  watchEffect,
  watch,
} from "vue";
import { useGeometryStore } from "@/stores/geometry";
import { renderScene } from "./renderer/renderScene";
import {
  createDefaultView,
  type ViewState,
  type Vec2,
  type SelectionState,
} from "@/canvas/types";
import { screenToWorld } from "@/canvas/utils/geom";
import { hitTestScene } from "@/canvas/utils/hitTest";

const canvasRef = ref<HTMLCanvasElement | null>(null);
const geometryStore = useGeometryStore();

let ctx: CanvasRenderingContext2D | null = null;
let ro: ResizeObserver | null = null;

const viewState: ViewState = createDefaultView({ width: 0, height: 0 });

const selectionState: SelectionState = {
  selectedIds: new Set<string>(),
  hoveredId: undefined,
};

// 正在被拖拽的点
let draggingPointId: string | null = null;

// 线段工具的第一点击点
let pendingSegmentStartPointId: string | null = null;

// 圆工具的圆心点
let pendingCircleCenterPointId: string | null = null;

/**
 * 工具切换时，清空“半成品”的线段/圆心状态
 * 不管是键盘 1/2/3 还是工具栏按钮，只要 geometry.currentTool 变了就会触发
 */
watch(
  () => geometryStore.currentTool,
  () => {
    pendingSegmentStartPointId = null;
    pendingCircleCenterPointId = null;
  }
);

function syncCanvasSize(canvas: HTMLCanvasElement) {
  const dprRaw = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();

  const wLogical = rect.width / (1 / dprRaw);
  const hLogical = rect.height / (1 / dprRaw);

  const w = Math.max(1, Math.floor(wLogical));
  const h = Math.max(1, Math.floor(hLogical));

  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;

  viewState.viewport.width = w;
  viewState.viewport.height = h;
}

// 使用事件的 offset 坐标 这样不用自己做减法
function getCanvasScreenPos(evt: PointerEvent, canvas: HTMLCanvasElement): Vec2 {
  const rect = canvas.getBoundingClientRect();

  const ratioXInv = rect.width === 0 ? 1 : rect.width / canvas.width;
  const ratioYInv = rect.height === 0 ? 1 : rect.height / canvas.height;

  const x = evt.offsetX / ratioXInv;
  const y = evt.offsetY / ratioYInv;

  return { x, y };
}

function renderAll() {
  if (!ctx) return;
  renderScene(ctx, geometryStore.scene, viewState, selectionState);
}

function handleDeleteSelected() {
  const ids = Array.from(selectionState.selectedIds);
  if (ids.length === 0) {
    return;
  }

  for (const id of ids) {
    geometryStore.deleteElementById(id);
  }

  selectionState.selectedIds.clear();
  selectionState.hoveredId = undefined;
  draggingPointId = null;
  pendingSegmentStartPointId = null;
  pendingCircleCenterPointId = null;

  renderAll();
}

function handlePointerDownDefault(screenPos: Vec2) {
  const hit = hitTestScene(geometryStore.scene, viewState, screenPos);

  if (hit) {
    if (hit.kind === "point") {
      draggingPointId = hit.id;
      selectionState.selectedIds.clear();
      selectionState.selectedIds.add(hit.id);
      selectionState.hoveredId = hit.id;
      renderAll();
      return;
    }

    // 命中线段或圆: 仅选中,不拖拽
    draggingPointId = null;
    selectionState.selectedIds.clear();
    selectionState.selectedIds.add(hit.id);
    selectionState.hoveredId = hit.id;
    renderAll();
    return;
  }

  // 没有命中任何图元: 在空白处创建新点
  const worldPos = screenToWorld(viewState, screenPos);

  const result = geometryStore.addPointAtWorldPosition(worldPos.x, worldPos.y);

  if (result.ok && result.pointId) {
    selectionState.selectedIds.clear();
    selectionState.selectedIds.add(result.pointId);
    selectionState.hoveredId = result.pointId;
  }

  renderAll();
}

// 线段工具模式 连续点两个点 创建线段
function handlePointerDownSegment(screenPos: Vec2) {
  const hit = hitTestScene(geometryStore.scene, viewState, screenPos);
  if (!hit || hit.kind !== "point") {
    return;
  }

  const pointId = hit.id;

  if (!pendingSegmentStartPointId) {
    pendingSegmentStartPointId = pointId;
    selectionState.selectedIds.clear();
    selectionState.selectedIds.add(pointId);
    selectionState.hoveredId = pointId;
    renderAll();
    return;
  }

  if (pendingSegmentStartPointId === pointId) {
    // 第二次点到同一个点 当作取消
    pendingSegmentStartPointId = null;
    selectionState.selectedIds.clear();
    selectionState.hoveredId = undefined;
    renderAll();
    return;
  }

  const result = geometryStore.addSegmentBetweenPoints(
    pendingSegmentStartPointId,
    pointId
  );

  pendingSegmentStartPointId = null;

  if (result.ok && result.segmentId) {
    selectionState.selectedIds.clear();
    selectionState.selectedIds.add(result.segmentId);
    selectionState.hoveredId = result.segmentId;
  }

  renderAll();
}

// 圆工具模式 第一次选圆心 第二次选圆上的点
function handlePointerDownCircle(screenPos: Vec2) {
  const hit = hitTestScene(geometryStore.scene, viewState, screenPos);
  if (!hit || hit.kind !== "point") {
    return;
  }

  const pointId = hit.id;

  if (!pendingCircleCenterPointId) {
    pendingCircleCenterPointId = pointId;
    selectionState.selectedIds.clear();
    selectionState.selectedIds.add(pointId);
    selectionState.hoveredId = pointId;
    renderAll();
    return;
  }

  if (pendingCircleCenterPointId === pointId) {
    // 再次点同一点 取消
    pendingCircleCenterPointId = null;
    selectionState.selectedIds.clear();
    selectionState.hoveredId = undefined;
    renderAll();
    return;
  }

  const result = geometryStore.addCircleFromPoints(
    pendingCircleCenterPointId,
    pointId
  );

  pendingCircleCenterPointId = null;

  if (result.ok && result.circleId) {
    selectionState.selectedIds.clear();
    selectionState.selectedIds.add(result.circleId);
    selectionState.hoveredId = result.circleId;
  }

  renderAll();
}

// 指针按下 根据当前工具模式分发
function onPointerDown(evt: PointerEvent) {
  const canvas = canvasRef.value;
  if (!canvas || !ctx) return;
  if (evt.button !== 0) return;

  evt.preventDefault();

  const screenPos = getCanvasScreenPos(evt, canvas);
  const tool = geometryStore.currentTool;

  if (tool === "segment") {
    handlePointerDownSegment(screenPos);
    return;
  }

  if (tool === "circle") {
    handlePointerDownCircle(screenPos);
    return;
  }

  // 默认视为“点工具”：选中/拖拽点，空白处创建点
  handlePointerDownDefault(screenPos);
}

// 移动时 点工具模式才支持拖拽 其他工具模式只做悬停高亮
function onPointerMove(evt: PointerEvent) {
  const canvas = canvasRef.value;
  if (!canvas || !ctx) return;

  const screenPos = getCanvasScreenPos(evt, canvas);

  if (geometryStore.currentTool === "point" && draggingPointId) {
    const worldPos = screenToWorld(viewState, screenPos);
    geometryStore.updatePointPosition(draggingPointId, worldPos.x, worldPos.y);
    renderAll();
    return;
  }

  const hit = hitTestScene(geometryStore.scene, viewState, screenPos);
  selectionState.hoveredId = hit ? hit.id : undefined;
  renderAll();
}

// 松开或离开画布时 结束拖拽
function onPointerUp(evt: PointerEvent) {
  if (evt.type === "pointerup" && evt.button !== 0) return;
  draggingPointId = null;
}

// 键盘快捷键切换工具
function handleKeyDown(evt: KeyboardEvent) {
  if (evt.key === "1") {
    geometryStore.setCurrentTool("point");
    return;
  }

  if (evt.key === "2") {
    geometryStore.setCurrentTool("segment");
    return;
  }

  if (evt.key === "3") {
    geometryStore.setCurrentTool("circle");
    return;
  }

  if (evt.key === "Delete" || evt.key === "Backspace") {
    handleDeleteSelected();
  }
}

onMounted(() => {
  const canvas = canvasRef.value;
  if (!canvas) return;

  ctx = canvas.getContext("2d");
  if (!ctx) return;

  syncCanvasSize(canvas);

  ro = new ResizeObserver(() => {
    syncCanvasSize(canvas);
    if (ctx) {
      renderAll();
    }
  });
  ro.observe(canvas);

  window.addEventListener("keydown", handleKeyDown);
});

onBeforeUnmount(() => {
  ro?.disconnect();
  ro = null;
  window.removeEventListener("keydown", handleKeyDown);
});

watchEffect(() => {
  if (!ctx) return;
  renderAll();
});
</script>

