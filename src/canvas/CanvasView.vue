<template>
  <canvas
    ref="canvasRef"
    style="width: 100%; height: 100%; touch-action: none;"
    @pointerdown="onPointerDown"
    @pointermove="onPointerMove"
    @pointerup="onPointerUp"
    @pointerleave="onPointerUp"
    @pointercancel="onPointerCancel"
    @lostpointercapture="onPointerCancel"
    @wheel.prevent="onWheel"
    @contextmenu.prevent
  ></canvas>
</template>

<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount, watch } from "vue";
import { useGeometryStore } from "@/stores/geometry";
import { renderScene } from "./renderer/renderScene";
import {
  createDefaultView,
  type ViewState,
  type Vec2,
  type SelectionState,
} from "@/canvas/types";
import { screenToWorld, panByPixels, zoomAt } from "@/canvas/utils/geom";
import { hitTestScene } from "@/canvas/utils/hitTest";
import { useViewStore } from "@/stores/view";

const canvasRef = ref<HTMLCanvasElement | null>(null);
const geometryStore = useGeometryStore();
const viewStore = useViewStore();

let ctx: CanvasRenderingContext2D | null = null;
let ro: ResizeObserver | null = null;

const viewState: ViewState = createDefaultView({ width: 0, height: 0 });
viewState.center.x = viewStore.center.x;
viewState.center.y = viewStore.center.y;
viewState.zoom = viewStore.zoom;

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

// 组合工具：收集多边形顶点
let pendingCompositePointIds: string[] = [];

/** Space + 拖拽平移 */
let spaceDown = false;
let isPanning = false;
let panLastScreen: Vec2 | null = null;

function updateCanvasCursor() {
  const canvas = canvasRef.value;
  if (!canvas) return;
  canvas.style.cursor = isPanning ? "grabbing" : spaceDown ? "grab" : "default";
}

/**
 * 关键：用于“首次点击后布局变化导致 canvas resize”的锚定补偿
 */
type ResizeAnchor = {
  clientX: number;
  clientY: number;
  world: Vec2;
  expiresAt: number;
};
let resizeAnchor: ResizeAnchor | null = null;
const ANCHOR_TTL_MS = 500;

function armResizeAnchor(evt: PointerEvent, world: Vec2) {
  resizeAnchor = {
    clientX: evt.clientX,
    clientY: evt.clientY,
    world: { ...world },
    expiresAt: performance.now() + ANCHOR_TTL_MS,
  };
}

function isTypingNow(): boolean {
  const el = document.activeElement as HTMLElement | null;
  if (!el) return false;
  const tag = el.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || el.isContentEditable;
}

function syncCanvasSize(canvas: HTMLCanvasElement) {
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();

  const w = Math.max(1, Math.round(rect.width * dpr));
  const h = Math.max(1, Math.round(rect.height * dpr));

  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;

  viewState.viewport.width = w;
  viewState.viewport.height = h;
}

function getCanvasScreenPosFromClient(
  clientX: number,
  clientY: number,
  canvas: HTMLCanvasElement
): Vec2 {
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  return {
    x: (clientX - rect.left) * dpr,
    y: (clientY - rect.top) * dpr,
  };
}

function getCanvasScreenPos(evt: PointerEvent, canvas: HTMLCanvasElement): Vec2 {
  return getCanvasScreenPosFromClient(evt.clientX, evt.clientY, canvas);
}

function applyResizeAnchorIfNeeded(canvas: HTMLCanvasElement) {
  if (!resizeAnchor) return;

  if (performance.now() > resizeAnchor.expiresAt) {
    resizeAnchor = null;
    return;
  }

  const screenNow = getCanvasScreenPosFromClient(
    resizeAnchor.clientX,
    resizeAnchor.clientY,
    canvas
  );
  const worldNow = screenToWorld(viewState, screenNow);

  viewState.center.x += resizeAnchor.world.x - worldNow.x;
  viewState.center.y += resizeAnchor.world.y - worldNow.y;

  viewStore.setView(viewState.center, viewState.zoom);

  resizeAnchor = null;
}

function renderAll() {
  if (!ctx) return;
  renderScene(ctx, geometryStore.scene, viewState, selectionState);
}

watch(
  () => geometryStore.currentTool,
  () => {
    pendingSegmentStartPointId = null;
    pendingCircleCenterPointId = null;
    pendingCompositePointIds = [];
  }
);

watch(
  () => geometryStore.selectedId,
  (id) => {
    selectionState.selectedIds.clear();
    if (id) selectionState.selectedIds.add(id);
    if (ctx) renderAll();
  },
  { immediate: true }
);

watch(
  () => geometryStore.sceneRevision,
  () => {
    if (ctx) renderAll();
  },
  { flush: "post" }
);

watch(
  () => [viewStore.center.x, viewStore.center.y, viewStore.zoom],
  () => {
    viewState.center.x = viewStore.center.x;
    viewState.center.y = viewStore.center.y;
    viewState.zoom = viewStore.zoom;
    if (ctx) renderAll();
  },
  { flush: "post" }
);

function handleDeleteSelected() {
  const ids = Array.from(selectionState.selectedIds);
  if (ids.length === 0) return;

  for (const id of ids) {
    geometryStore.deleteElementById(id);
  }

  selectionState.selectedIds.clear();
  geometryStore.clearSelection();
  selectionState.hoveredId = undefined;
  draggingPointId = null;
  pendingSegmentStartPointId = null;
  pendingCircleCenterPointId = null;

  renderAll();
}

function selectHit(hit: ReturnType<typeof hitTestScene>) {
  if (!hit) return false;

  selectionState.selectedIds.clear();
  selectionState.selectedIds.add(hit.id);
  geometryStore.setSelectedId(hit.id);
  selectionState.hoveredId = hit.id;
  renderAll();
  return true;
}

function handlePointerDownDefault(evt: PointerEvent, screenPos: Vec2, preHit?: ReturnType<typeof hitTestScene>) {
  const hit = preHit ?? hitTestScene(geometryStore.scene, viewState, screenPos);

  if (hit) {
    if (hit.kind === "point") {
      draggingPointId = hit.id;
      selectionState.selectedIds.clear();
      selectionState.selectedIds.add(hit.id);
      geometryStore.setSelectedId(hit.id);
      selectionState.hoveredId = hit.id;
      renderAll();
      return;
    }

    draggingPointId = null;
    selectionState.selectedIds.clear();
    selectionState.selectedIds.add(hit.id);
    geometryStore.setSelectedId(hit.id);
    selectionState.hoveredId = hit.id;
    renderAll();
    return;
  }

  const worldPos = screenToWorld(viewState, screenPos);

  // 若随后发生 resize，做锚定补偿
  armResizeAnchor(evt, worldPos);

  const result = geometryStore.addPointAtWorldPosition(worldPos.x, worldPos.y);

  if (result.ok && result.pointId) {
    selectionState.selectedIds.clear();
    selectionState.selectedIds.add(result.pointId);
    geometryStore.setSelectedId(result.pointId);
    selectionState.hoveredId = result.pointId;
  }

  renderAll();
}

function handlePointerDownComposite(evt: PointerEvent, screenPos: Vec2, preHit?: ReturnType<typeof hitTestScene>) {
  const hit = preHit ?? hitTestScene(geometryStore.scene, viewState, screenPos);

  let pointId: string | null = null;
  if (hit && hit.kind === "point") {
    pointId = hit.id;
  }

  if (!pointId) {
    const worldPos = screenToWorld(viewState, screenPos);
    armResizeAnchor(evt, worldPos);
    const res = geometryStore.addPointAtWorldPosition(worldPos.x, worldPos.y);
    if (res.ok && res.pointId) pointId = res.pointId;
  }

  if (!pointId) return;

  const firstId = pendingCompositePointIds[0];
  const alreadyClosed = firstId && pointId === firstId && pendingCompositePointIds.length >= 3;

  if (alreadyClosed) {
    const res = geometryStore.createCompositeFromPointIds([...pendingCompositePointIds]);
    pendingCompositePointIds = [];
    if (res.ok && res.id) {
      selectionState.selectedIds.clear();
      selectionState.selectedIds.add(res.id);
      geometryStore.setSelectedId(res.id);
    }
    renderAll();
    return;
  }

  // 防重复：连续点相同则忽略
  if (pendingCompositePointIds[pendingCompositePointIds.length - 1] === pointId) {
    return;
  }

  pendingCompositePointIds.push(pointId);
  selectionState.selectedIds.clear();
  pendingCompositePointIds.forEach((id) => selectionState.selectedIds.add(id));
  geometryStore.setSelectedId(pointId);
  selectionState.hoveredId = pointId;
  renderAll();
}

function handlePointerDownSegment(screenPos: Vec2, preHit?: ReturnType<typeof hitTestScene>) {
  const hit = preHit ?? hitTestScene(geometryStore.scene, viewState, screenPos);
  if (!hit) return;

  if (hit.kind !== "point") {
    selectHit(hit);
    return;
  }

  const pointId = hit.id;

  if (!pendingSegmentStartPointId) {
    pendingSegmentStartPointId = pointId;
    selectionState.selectedIds.clear();
    selectionState.selectedIds.add(pointId);
    geometryStore.setSelectedId(pointId);
    selectionState.hoveredId = pointId;
    renderAll();
    return;
  }

  if (pendingSegmentStartPointId === pointId) {
    pendingSegmentStartPointId = null;
    selectionState.selectedIds.clear();
    geometryStore.clearSelection();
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
    geometryStore.setSelectedId(result.segmentId);
    selectionState.hoveredId = result.segmentId;
  }

  renderAll();
}

function handlePointerDownCircle(screenPos: Vec2, preHit?: ReturnType<typeof hitTestScene>) {
  const hit = preHit ?? hitTestScene(geometryStore.scene, viewState, screenPos);
  if (!hit) return;

  if (hit.kind !== "point") {
    selectHit(hit);
    return;
  }

  const pointId = hit.id;

  if (!pendingCircleCenterPointId) {
    pendingCircleCenterPointId = pointId;
    selectionState.selectedIds.clear();
    selectionState.selectedIds.add(pointId);
    geometryStore.setSelectedId(pointId);
    selectionState.hoveredId = pointId;
    renderAll();
    return;
  }

  if (pendingCircleCenterPointId === pointId) {
    pendingCircleCenterPointId = null;
    selectionState.selectedIds.clear();
    geometryStore.clearSelection();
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
    geometryStore.setSelectedId(result.circleId);
    selectionState.hoveredId = result.circleId;
  }

  renderAll();
}

function startPan(evt: PointerEvent, screenPos: Vec2) {
  const canvas = canvasRef.value;
  if (!canvas) return;

  isPanning = true;
  panLastScreen = screenPos;
  draggingPointId = null;

  updateCanvasCursor();

  try {
    canvas.setPointerCapture(evt.pointerId);
  } catch {
    // ignore
  }
}

function stopPan(evt?: PointerEvent) {
  const canvas = canvasRef.value;

  isPanning = false;
  panLastScreen = null;

  updateCanvasCursor();

  if (canvas && evt) {
    try {
      canvas.releasePointerCapture(evt.pointerId);
    } catch {
      // ignore
    }
  }
}

// 指针按下：左键正常交互；右键拖拽平移；Space+左键平移
function onPointerDown(evt: PointerEvent) {
  const canvas = canvasRef.value;
  if (!canvas || !ctx) return;

  const isLeft = evt.button === 0;
  const isRight = evt.button === 2;
  if (!isLeft && !isRight) return;

  evt.preventDefault();

  syncCanvasSize(canvas);
  const screenPos = getCanvasScreenPos(evt, canvas);
  const preHit = hitTestScene(geometryStore.scene, viewState, screenPos);

  // ✅ 右键拖拽：直接平移（优先级最高）
  if (isRight) {
    startPan(evt, screenPos);
    return;
  }

  // ✅ Space + 左键拖拽：平移
  if (spaceDown) {
    startPan(evt, screenPos);
    return;
  }

  const tool = geometryStore.currentTool;
  if (tool === "segment") return handlePointerDownSegment(screenPos, preHit);
  if (tool === "circle") return handlePointerDownCircle(screenPos, preHit);
  if (tool === "composite") return handlePointerDownComposite(evt, screenPos, preHit);

  handlePointerDownDefault(evt, screenPos, preHit);
}

// 移动：平移时不做 hover/hitTest（小优化）
function onPointerMove(evt: PointerEvent) {
  const canvas = canvasRef.value;
  if (!canvas || !ctx) return;

  syncCanvasSize(canvas);
  const screenPos = getCanvasScreenPos(evt, canvas);

  // 平移
  if (isPanning && panLastScreen) {
    const deltaPx = {
      x: screenPos.x - panLastScreen.x,
      y: screenPos.y - panLastScreen.y,
    };
    const next = panByPixels(viewState, deltaPx);
    viewState.center.x = next.center.x;
    viewState.center.y = next.center.y;

    panLastScreen = screenPos;
    viewStore.setView(viewState.center, viewState.zoom);
    renderAll();
    return; // ✅ 小优化：不 hitTest
  }

  // 拖拽点
  if (geometryStore.currentTool === "point" && draggingPointId) {
    const worldPos = screenToWorld(viewState, screenPos);
    geometryStore.updatePointPosition(draggingPointId, worldPos.x, worldPos.y);
    renderAll();
    return;
  }

  // 悬停
  const hit = hitTestScene(geometryStore.scene, viewState, screenPos);
  selectionState.hoveredId = hit ? hit.id : undefined;
  renderAll();
}

// 松开：只要在平移就结束
 function onPointerUp(evt: PointerEvent) {
   if (isPanning) {
     stopPan(evt);
     return;
   }
   
   if (draggingPointId) {
     draggingPointId = null;
     geometryStore.recomputeDeterministicRelations();
     geometryStore.bumpSceneRevision();
     renderAll();
     return;
   }

  // 组合工具：点击空白也允许创建新点后收集，松开时不做额外处理
 
    // 点拖拽只由左键开始
    if (evt.type === "pointerup" && evt.button !== 0) return;
    draggingPointId = null;
    // 这里如果以后要做“点击空白处取消选中/创建点”等非拖拽逻辑，
    // 可以只对左键 pointerup 生效；否则这一段也可以直接不要。
    // if (evt.type === "pointerup" && evt.button !== 0) return;
 }

function onPointerCancel(evt: PointerEvent) {
  if (isPanning) stopPan(evt);
  if (draggingPointId) {
    draggingPointId = null;
    geometryStore.recomputeDeterministicRelations();
    geometryStore.bumpSceneRevision();
    renderAll();
  }
}

// 也可以绑在 canvas 的 lostpointercapture 上调用同样逻辑

// 滚轮缩放：以鼠标位置为锚点
function onWheel(evt: WheelEvent) {
  const canvas = canvasRef.value;
  if (!canvas || !ctx) return;

  evt.preventDefault();
  syncCanvasSize(canvas);

  const anchor = getCanvasScreenPosFromClient(evt.clientX, evt.clientY, canvas);

  const factor = Math.exp(-evt.deltaY * 0.001);

  const next = zoomAt(viewState, factor, anchor);
  viewState.zoom = next.zoom;
  viewState.center.x = next.center.x;
  viewState.center.y = next.center.y;
  
  viewStore.setView(viewState.center, viewState.zoom);

  renderAll();
}

// 键盘：Space 平移；1/2/3 切工具；Del/Backspace 删除
function handleKeyDown(evt: KeyboardEvent) {
  if (isTypingNow()) return;

  if (evt.code === "Space") {
    evt.preventDefault();
    spaceDown = true;
    updateCanvasCursor();
    return;
  }

  if (evt.key === "1") return geometryStore.setCurrentTool("point");
  if (evt.key === "2") return geometryStore.setCurrentTool("segment");
  if (evt.key === "3") return geometryStore.setCurrentTool("circle");

  if (evt.key === "Delete" || evt.key === "Backspace") {
    evt.preventDefault();
    handleDeleteSelected();
  }
}

function handleKeyUp(evt: KeyboardEvent) {
  if (evt.code === "Space") {
    spaceDown = false;
    if (isPanning) stopPan();
    updateCanvasCursor();
  }
}

onMounted(() => {
  const canvas = canvasRef.value;
  if (!canvas) return;

  ctx = canvas.getContext("2d");
  if (!ctx) return;

  syncCanvasSize(canvas);
  renderAll();
  updateCanvasCursor();

  ro = new ResizeObserver(() => {
    syncCanvasSize(canvas);
    applyResizeAnchorIfNeeded(canvas);
    renderAll();
  });
  ro.observe(canvas);

  window.addEventListener("keydown", handleKeyDown);
  window.addEventListener("keyup", handleKeyUp);
});

onBeforeUnmount(() => {
  ro?.disconnect();
  ro = null;
  window.removeEventListener("keydown", handleKeyDown);
  window.removeEventListener("keyup", handleKeyUp);
});
</script>
