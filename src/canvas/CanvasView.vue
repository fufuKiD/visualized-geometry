<template>
  <div class="absolute inset-0 w-full h-full canvas-surface">
    <canvas
      ref="canvasRef"
      class="w-full h-full"
      style="touch-action: none;"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp"
      @pointerleave="onPointerUp"
      @pointercancel="onPointerCancel"
      @lostpointercapture="onPointerCancel"
      @wheel.prevent="onWheel"
      @contextmenu.prevent
    ></canvas>

    <div class="pointer-events-none fixed bottom-3 right-3 flex items-end gap-2 z-20">
      <div class="pointer-events-auto inline-flex items-center gap-1 p-1 rounded-full mode-switch shadow-lg">
        <button
          type="button"
          class="px-3 py-1.5 rounded-full text-[11px] mode-pill"
          :class="viewStore.viewMode === 'plain' ? 'is-active' : ''"
          @click="setViewMode('plain')"
        >空白</button>
        <button
          type="button"
          class="px-3 py-1.5 rounded-full text-[11px] mode-pill"
          :class="viewStore.viewMode === 'grid' ? 'is-active' : ''"
          @click="setViewMode('grid')"
        >坐标系</button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount, watch, computed } from "vue";
import { useGeometryStore } from "@/stores/geometry";
import { renderScene } from "./renderer/renderScene";
import {
  createDefaultView,
  type ViewState,
  type Vec2,
  type SelectionState,
} from "@/canvas/types";
import { screenToWorld, panByPixels, zoomAt, worldToScreen } from "@/canvas/utils/geom";
import { hitTestScene } from "@/canvas/utils/hitTest";
import { useViewStore } from "@/stores/view";
import { computeCompositeProperties } from "@/core/geometry/properties";
import { useUiStore } from "@/stores/ui";

const canvasRef = ref<HTMLCanvasElement | null>(null);
const geometryStore = useGeometryStore();
const viewStore = useViewStore();
const uiStore = useUiStore();
const isGridView = computed(() => viewStore.viewMode === "grid");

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
interface PointMeta {
  id: string;
  created: boolean;
}
let pendingSegmentStartPoint: PointMeta | null = null;

// 圆工具的圆心点
let pendingCircleCenterPoint: PointMeta | null = null;

// 组合工具：收集多边形顶点
let pendingCompositePoints: PointMeta[] = [];
let compositePreviewScreen: Vec2 | null = null;

// 线段/圆预览
let segmentPreviewScreen: Vec2 | null = null;
let circlePreviewScreen: Vec2 | null = null;

// 点拖拽时的吸附预览
let snapPreviewScreen: Vec2 | null = null;
let snapPreviewKind: "segment" | "circle" | null = null;
let snapPreviewId: string | null = null;

// 拖拽候选点（任意工具，只要点击了点并略微拖动就开始移动）
let pendingDragCandidateId: string | null = null;
let dragStartScreen: Vec2 | null = null;
let isDraggingPoint = false;

// 非点图元拖拽状态
type ShapeDragKind = "segment" | "circle" | "composite";
type ShapeDragState = {
  kind: ShapeDragKind;
  shapeId: string;
  pointIds: string[];
  startWorldById: Record<string, Vec2>;
  dragStartScreen: Vec2;
  dragStartWorld: Vec2;
};
let pendingShapeDrag: ShapeDragState | null = null;
let activeShapeDrag: ShapeDragState | null = null;
let dragHistoryCaptured = false;

const POINT_REUSE_TOLERANCE_PX = 14;
const DRAG_THRESHOLD_PX = 6;
const SNAP_TOLERANCE_PX = 10;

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
  const theme = document.documentElement.getAttribute("data-theme") as 'dark' | 'light' | 'green' | null;
  renderScene(ctx, geometryStore.scene, viewState, selectionState, { showGrid: isGridView.value, theme: theme ?? 'dark' });
  drawCompositePreview();
  drawSegmentPreview();
  drawCirclePreview();
  drawSnapPreview();
}

function setViewMode(mode: "plain" | "grid") {
  if (viewStore.viewMode === mode) return;
  viewStore.setViewMode(mode);
  renderAll();
}

function drawCompositePreview() {
  if (!ctx) return;
  if (geometryStore.currentTool !== "composite") return;
  if (!compositePreviewScreen) return;
  if (pendingCompositePoints.length === 0) return;

  const lastMeta = pendingCompositePoints[pendingCompositePoints.length - 1];
  const lastPt = geometryStore.scene.points[lastMeta.id];
  if (!lastPt) return;

  const previewWorld = screenToWorld(viewState, compositePreviewScreen);
  const isInvalid = wouldCreateSelfIntersection(previewWorld, false);

  const lastScreen = worldToScreen(viewState, { x: lastPt.x, y: lastPt.y });

  ctx.save();
  ctx.strokeStyle = isInvalid ? "rgba(248,113,113,0.9)" : "rgba(96,165,250,0.9)";
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 4]);
  ctx.beginPath();
  ctx.moveTo(lastScreen.x, lastScreen.y);
  ctx.lineTo(compositePreviewScreen.x, compositePreviewScreen.y);
  ctx.stroke();
  ctx.restore();
}

function drawSegmentPreview() {
  if (!ctx) return;
  if (geometryStore.currentTool !== "segment") return;
  if (!segmentPreviewScreen) return;
  if (!pendingSegmentStartPoint) return;

  const startPt = geometryStore.scene.points[pendingSegmentStartPoint.id];
  if (!startPt) return;

  const startScreen = worldToScreen(viewState, { x: startPt.x, y: startPt.y });

  ctx.save();
  ctx.strokeStyle = "rgba(96,165,250,0.9)";
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 4]);
  ctx.beginPath();
  ctx.moveTo(startScreen.x, startScreen.y);
  ctx.lineTo(segmentPreviewScreen.x, segmentPreviewScreen.y);
  ctx.stroke();
  ctx.restore();
}

function drawCirclePreview() {
  if (!ctx) return;
  if (geometryStore.currentTool !== "circle") return;
  if (!circlePreviewScreen) return;
  if (!pendingCircleCenterPoint) return;

  const center = geometryStore.scene.points[pendingCircleCenterPoint.id];
  if (!center) return;

  const centerScreen = worldToScreen(viewState, { x: center.x, y: center.y });
  const pxRadius = Math.hypot(circlePreviewScreen.x - centerScreen.x, circlePreviewScreen.y - centerScreen.y);
  if (!Number.isFinite(pxRadius) || pxRadius <= 0) return;

  ctx.save();
  ctx.strokeStyle = "rgba(96,165,250,0.9)";
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 4]);
  ctx.beginPath();
  ctx.moveTo(centerScreen.x, centerScreen.y);
  ctx.lineTo(circlePreviewScreen.x, circlePreviewScreen.y);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(centerScreen.x, centerScreen.y, pxRadius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawSnapPreview() {
  if (!ctx) return;
  if (!snapPreviewScreen || !snapPreviewKind) return;

  ctx.save();
  ctx.fillStyle = snapPreviewKind === "segment" ? "rgba(74,222,128,0.9)" : "rgba(129,140,248,0.9)";
  ctx.strokeStyle = ctx.fillStyle;
  ctx.lineWidth = 2;
  const r = 6;
  ctx.beginPath();
  ctx.arc(snapPreviewScreen.x, snapPreviewScreen.y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function focusElementById(id: string) {
  selectionState.selectedIds.clear();
  selectionState.selectedIds.add(id);
  geometryStore.setSelectedId(id);
  selectionState.hoveredId = id;
}

function setDragCandidate(pointId: string, screenPos: Vec2) {
  pendingDragCandidateId = pointId;
  dragStartScreen = screenPos;
  isDraggingPoint = false;
  draggingPointId = null;
}

function clearDragState() {
  draggingPointId = null;
  pendingDragCandidateId = null;
  dragStartScreen = null;
  isDraggingPoint = false;
  pendingShapeDrag = null;
  activeShapeDrag = null;
  dragHistoryCaptured = false;
}

function collectShapePointIds(kind: ShapeDragKind, shapeId: string): string[] {
  if (kind === "segment") {
    const seg = geometryStore.scene.segments[shapeId];
    if (!seg) return [];
    const owned = seg.ownedPointIds ?? [];
    return [seg.startPointId, seg.endPointId, ...owned];
  }

  if (kind === "circle") {
    const circle = geometryStore.scene.circles[shapeId];
    if (!circle) return [];
    const owned = circle.ownedPointIds ?? [];
    return [circle.centerPointId, ...owned];
  }

  if (kind === "composite") {
    const cmp = geometryStore.scene.composites[shapeId];
    if (!cmp) return [];
    const owned = cmp.ownedPointIds ?? [];
    try {
      const props = computeCompositeProperties(cmp, geometryStore.scene);
      return Array.from(new Set([...props.vertexPointIds, ...owned]));
    } catch {
      return [];
    }
  }

  return [];
}

function setShapeDragCandidate(kind: ShapeDragKind, shapeId: string, screenPos: Vec2) {
  const pointIds = collectShapePointIds(kind, shapeId);
  if (pointIds.length === 0) return;

  const uniquePointIds = Array.from(new Set(pointIds)).filter((pid) => geometryStore.scene.points[pid]);
  if (uniquePointIds.length === 0) return;

  const startWorldById: Record<string, Vec2> = {};
  uniquePointIds.forEach((pid) => {
    const pt = geometryStore.scene.points[pid];
    if (pt) {
      startWorldById[pid] = { x: pt.x, y: pt.y };
    }
  });

  const dragStartWorld = screenToWorld(viewState, screenPos);

  pendingShapeDrag = {
    kind,
    shapeId,
    pointIds: uniquePointIds,
    startWorldById,
    dragStartScreen: screenPos,
    dragStartWorld,
  };
  activeShapeDrag = null;
  pendingDragCandidateId = null;
  dragStartScreen = null;
  isDraggingPoint = false;
  draggingPointId = null;
  clearSnapPreview();
}

function clearCompositePreview() {
  compositePreviewScreen = null;
}

function clearSegmentPreview() {
  segmentPreviewScreen = null;
}

function clearCirclePreview() {
  circlePreviewScreen = null;
}

function clearSnapPreview() {
  snapPreviewScreen = null;
  snapPreviewKind = null;
  snapPreviewId = null;
}

function findNearestPointWithin(screenPos: Vec2, tolerancePx: number): string | null {
  let bestId: string | null = null;
  let bestDist = tolerancePx;

  for (const pt of Object.values(geometryStore.scene.points)) {
    const sp = worldToScreen(viewState, { x: pt.x, y: pt.y });
    const dx = sp.x - screenPos.x;
    const dy = sp.y - screenPos.y;
    const dist = Math.hypot(dx, dy);

    if (dist <= tolerancePx && (bestId === null || dist < bestDist)) {
      bestId = pt.id;
      bestDist = dist;
    }
  }

  return bestId;
}

function projectToSegmentWorld(p: Vec2, a: Vec2, b: Vec2) {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const abLen2 = abx * abx + aby * aby;
  if (abLen2 === 0) return { point: a, t: 0 };
  let t = ((p.x - a.x) * abx + (p.y - a.y) * aby) / abLen2;
  t = Math.max(0, Math.min(1, t));
  return { point: { x: a.x + t * abx, y: a.y + t * aby }, t };
}

function findSnapTarget(screenPos: Vec2) {
  const worldPos = screenToWorld(viewState, screenPos);
  let best: { kind: "segment" | "circle"; id: string; world: Vec2; screen: Vec2; dist: number } | null = null;

  // 线段吸附
  for (const seg of Object.values(geometryStore.scene.segments)) {
    const p1 = geometryStore.scene.points[seg.startPointId];
    const p2 = geometryStore.scene.points[seg.endPointId];
    if (!p1 || !p2) continue;
    const proj = projectToSegmentWorld(worldPos, p1, p2);
    const projScreen = worldToScreen(viewState, proj.point);
    const distScreen = Math.hypot(projScreen.x - screenPos.x, projScreen.y - screenPos.y);
    if (distScreen <= SNAP_TOLERANCE_PX) {
      if (!best || distScreen < best.dist) {
        best = { kind: "segment", id: seg.id, world: proj.point, screen: projScreen, dist: distScreen };
      }
    }
  }

  // 圆吸附
  for (const circle of Object.values(geometryStore.scene.circles)) {
    const center = geometryStore.scene.points[circle.centerPointId];
    if (!center) continue;
    const dx = worldPos.x - center.x;
    const dy = worldPos.y - center.y;
    const len = Math.hypot(dx, dy);
    if (len === 0) continue;
    const nx = dx / len;
    const ny = dy / len;
    const snapWorld = { x: center.x + nx * circle.radius, y: center.y + ny * circle.radius };
    const snapScreen = worldToScreen(viewState, snapWorld);
    const distScreen = Math.hypot(snapScreen.x - screenPos.x, snapScreen.y - screenPos.y);
    if (distScreen <= SNAP_TOLERANCE_PX) {
      if (!best || distScreen < best.dist) {
        best = { kind: "circle", id: circle.id, world: snapWorld, screen: snapScreen, dist: distScreen };
      }
    }
  }

  return best;
}

function resolveOrCreatePointId(evt: PointerEvent, screenPos: Vec2, options: { allowCreate?: boolean } = {}) {
  const allowCreate = options.allowCreate ?? true;
  const existingPointId = findNearestPointWithin(screenPos, POINT_REUSE_TOLERANCE_PX);

  if (existingPointId) {
    return { pointId: existingPointId, created: false };
  }

  if (!allowCreate) return { pointId: null, created: false };

  const worldPos = screenToWorld(viewState, screenPos);
  const result = geometryStore.addPointAtWorldPosition(worldPos.x, worldPos.y);
  return { pointId: result.pointId ?? null, created: result.ok };
}

watch(
  () => geometryStore.currentTool,
  () => {
    pendingSegmentStartPoint = null;
    pendingCircleCenterPoint = null;
    pendingCompositePoints = [];
    clearCompositePreview();
    clearSegmentPreview();
    clearCirclePreview();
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
  () => uiStore.theme,
  () => {
    if (ctx) renderAll();
  },
  { immediate: true }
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
  clearDragState();
  pendingSegmentStartPoint = null;
  pendingCircleCenterPoint = null;
  pendingCompositePoints = [];
  clearCompositePreview();
  clearSegmentPreview();
  clearCirclePreview();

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
      selectionState.selectedIds.clear();
      selectionState.selectedIds.add(hit.id);
      geometryStore.setSelectedId(hit.id);
      setDragCandidate(hit.id, screenPos);
      focusElementById(hit.id);
      renderAll();
      return;
    }

    clearDragState();
    selectionState.selectedIds.clear();
    selectionState.selectedIds.add(hit.id);
    geometryStore.setSelectedId(hit.id);
    selectionState.hoveredId = hit.id;
    if (hit.kind === "segment" || hit.kind === "circle" || hit.kind === "composite") {
      setShapeDragCandidate(hit.kind, hit.id, screenPos);
    }
    renderAll();
    return;
  }

  const { pointId } = resolveOrCreatePointId(evt, screenPos);
  if (pointId) {
    setDragCandidate(pointId, screenPos);
    focusElementById(pointId);
  }

  renderAll();
}

function handlePointerDownComposite(
  evt: PointerEvent,
  screenPos: Vec2,
  preHit?: ReturnType<typeof hitTestScene>
) {
  const hit = preHit ?? hitTestScene(geometryStore.scene, viewState, screenPos);

  if (hit && hit.kind !== "point") {
    clearDragState();
    selectHit(hit);
    if (hit.kind === "segment" || hit.kind === "circle" || hit.kind === "composite") {
      setShapeDragCandidate(hit.kind, hit.id, screenPos);
    }
    return;
  }

  const { pointId, created } = resolveOrCreatePointId(evt, screenPos);
  if (!pointId) return;
  const pointMeta: PointMeta = { id: pointId, created };
  const pointWorld = geometryStore.scene.points[pointId];
  if (!pointWorld) return;

  setDragCandidate(pointId, screenPos);

  const firstMeta = pendingCompositePoints[0];
  const isClosing = firstMeta && pointId === firstMeta.id && pendingCompositePoints.length >= 3;

  if (isClosing) {
    const firstWorld = geometryStore.scene.points[firstMeta.id];
    if (!firstWorld) return;
    if (wouldCreateSelfIntersection({ x: firstWorld.x, y: firstWorld.y }, true)) {
      renderAll();
      return;
    }
    const pointIds = pendingCompositePoints.map((item) => item.id);
    const createdOwnedPointIds = Array.from(
      new Set(pendingCompositePoints.filter((item) => item.created).map((item) => item.id))
    );
    const options = createdOwnedPointIds.length > 0 ? { ownedPointIds: createdOwnedPointIds } : undefined;
    const res = geometryStore.createCompositeFromPointIds(pointIds, "组合图形", options);
    pendingCompositePoints = [];
    clearCompositePreview();
    if (res.ok && res.id) {
      selectionState.selectedIds.clear();
      selectionState.selectedIds.add(res.id);
      geometryStore.setSelectedId(res.id);
      selectionState.hoveredId = res.id;
    }
    renderAll();
    return;
  }

  const lastMeta = pendingCompositePoints[pendingCompositePoints.length - 1];
  if (lastMeta?.id === pointId) {
    return;
  }

  if (wouldCreateSelfIntersection({ x: pointWorld.x, y: pointWorld.y }, false)) {
    renderAll();
    return;
  }

  pendingCompositePoints.push(pointMeta);
  selectionState.selectedIds.clear();
  pendingCompositePoints.forEach((item) => selectionState.selectedIds.add(item.id));
  geometryStore.setSelectedId(pointId);
  selectionState.hoveredId = pointId;
  renderAll();
}

function handlePointerDownSegment(
  evt: PointerEvent,
  screenPos: Vec2,
  preHit?: ReturnType<typeof hitTestScene>
) {
  const hit = preHit ?? hitTestScene(geometryStore.scene, viewState, screenPos);

  if (hit && hit.kind !== "point") {
    clearDragState();
    selectHit(hit);
    if (hit.kind === "segment" || hit.kind === "circle" || hit.kind === "composite") {
      setShapeDragCandidate(hit.kind, hit.id, screenPos);
    }
    return;
  }

  const { pointId, created } = resolveOrCreatePointId(evt, screenPos);
  if (!pointId) return;
  const pointMeta: PointMeta = { id: pointId, created };

  setDragCandidate(pointId, screenPos);

  if (!pendingSegmentStartPoint) {
    pendingSegmentStartPoint = pointMeta;
    focusElementById(pointId);
    renderAll();
    return;
  }

  if (pendingSegmentStartPoint.id === pointId) {
    pendingSegmentStartPoint = null;
    selectionState.selectedIds.clear();
    geometryStore.clearSelection();
    selectionState.hoveredId = undefined;
    clearSegmentPreview();
    renderAll();
    return;
  }

  const ownedPointIds = [] as string[];
  if (pendingSegmentStartPoint.created) ownedPointIds.push(pendingSegmentStartPoint.id);
  if (pointMeta.created) ownedPointIds.push(pointId);

  const result = geometryStore.addSegmentBetweenPoints(
    pendingSegmentStartPoint.id,
    pointId,
    ownedPointIds.length > 0 ? { ownedPointIds } : undefined
  );
  pendingSegmentStartPoint = null;
  clearSegmentPreview();

  if (result.ok && result.segmentId) {
    selectionState.selectedIds.clear();
    selectionState.selectedIds.add(result.segmentId);
    geometryStore.setSelectedId(result.segmentId);
    selectionState.hoveredId = result.segmentId;
  }

  renderAll();
}

function handlePointerDownCircle(
  evt: PointerEvent,
  screenPos: Vec2,
  preHit?: ReturnType<typeof hitTestScene>
) {
  const hit = preHit ?? hitTestScene(geometryStore.scene, viewState, screenPos);

  if (hit && hit.kind !== "point") {
    clearDragState();
    selectHit(hit);
    if (hit.kind === "segment" || hit.kind === "circle" || hit.kind === "composite") {
      setShapeDragCandidate(hit.kind, hit.id, screenPos);
    }
    return;
  }

  const { pointId, created } = resolveOrCreatePointId(evt, screenPos);
  if (!pointId) return;
  const pointMeta: PointMeta = { id: pointId, created };

  setDragCandidate(pointId, screenPos);

  if (!pendingCircleCenterPoint) {
    pendingCircleCenterPoint = pointMeta;
    focusElementById(pointId);
    renderAll();
    return;
  }

  if (pendingCircleCenterPoint.id === pointId) {
    pendingCircleCenterPoint = null;
    selectionState.selectedIds.clear();
    geometryStore.clearSelection();
    selectionState.hoveredId = undefined;
    clearCirclePreview();
    renderAll();
    return;
  }

  const ownedPointIds = [] as string[];
  if (pendingCircleCenterPoint.created) ownedPointIds.push(pendingCircleCenterPoint.id);
  if (pointMeta.created) ownedPointIds.push(pointId);

  const result = geometryStore.addCircleFromPoints(
    pendingCircleCenterPoint.id,
    pointId,
    ownedPointIds.length > 0 ? { ownedPointIds } : undefined
  );
  pendingCircleCenterPoint = null;
  clearCirclePreview();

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
  if (tool === "segment") return handlePointerDownSegment(evt, screenPos, preHit);
  if (tool === "circle") return handlePointerDownCircle(evt, screenPos, preHit);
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

  // 拖拽点（任意工具，只要拖动了某个点就开始更新）
  if (pendingDragCandidateId && dragStartScreen && (evt.buttons & 1) !== 0) {
    const dx = screenPos.x - dragStartScreen.x;
    const dy = screenPos.y - dragStartScreen.y;
    const dist = Math.hypot(dx, dy);
    if (!isDraggingPoint && dist >= DRAG_THRESHOLD_PX) {
      isDraggingPoint = true;
      draggingPointId = pendingDragCandidateId;
      if (!dragHistoryCaptured) {
        geometryStore.pushHistorySnapshot();
        dragHistoryCaptured = true;
      }
    }
  }

  if (pendingShapeDrag && (evt.buttons & 1) !== 0) {
    const dx = screenPos.x - pendingShapeDrag.dragStartScreen.x;
    const dy = screenPos.y - pendingShapeDrag.dragStartScreen.y;
    const dist = Math.hypot(dx, dy);
    if (!activeShapeDrag && dist >= DRAG_THRESHOLD_PX) {
      activeShapeDrag = pendingShapeDrag;
      if (!dragHistoryCaptured) {
        geometryStore.pushHistorySnapshot();
        dragHistoryCaptured = true;
      }
    }
  }

  if (isDraggingPoint && draggingPointId) {
    const snap = findSnapTarget(screenPos);
    const worldPos = snap ? snap.world : screenToWorld(viewState, screenPos);
    geometryStore.updatePointPosition(draggingPointId, worldPos.x, worldPos.y, { skipHistory: true });
    if (snap) {
      snapPreviewScreen = snap.screen;
      snapPreviewKind = snap.kind;
      snapPreviewId = snap.id;
    } else {
      clearSnapPreview();
    }
    renderAll();
    return;
  }

  if (activeShapeDrag) {
    const currentWorld = screenToWorld(viewState, screenPos);
    const dx = currentWorld.x - activeShapeDrag.dragStartWorld.x;
    const dy = currentWorld.y - activeShapeDrag.dragStartWorld.y;

    for (const pid of activeShapeDrag.pointIds) {
      const base = activeShapeDrag.startWorldById[pid];
      if (!base) continue;
      geometryStore.updatePointPosition(pid, base.x + dx, base.y + dy, { skipHistory: true });
    }

    clearSnapPreview();
    renderAll();
    return;
  }

  // 悬停
  const hit = hitTestScene(geometryStore.scene, viewState, screenPos);
  selectionState.hoveredId = hit ? hit.id : undefined;
  if (!isDraggingPoint) {
    clearSnapPreview();
  }

  const tool = geometryStore.currentTool;
  if (tool === "composite" && pendingCompositePoints.length > 0) {
    compositePreviewScreen = screenPos;
  } else {
    clearCompositePreview();
  }

  if (tool === "segment" && pendingSegmentStartPoint) {
    segmentPreviewScreen = screenPos;
  } else {
    clearSegmentPreview();
  }

  if (tool === "circle" && pendingCircleCenterPoint) {
    circlePreviewScreen = screenPos;
  } else {
    clearCirclePreview();
  }
  renderAll();
}

// 松开：只要在平移就结束
function onPointerUp(evt: PointerEvent) {
  if (isPanning) {
    stopPan(evt);
    return;
  }

  const draggedPoint = isDraggingPoint && draggingPointId;
  const draggedShape = Boolean(activeShapeDrag);

  if (draggedPoint) {
    draggingPointId = null;
  }

  if (draggedPoint || draggedShape) {
    geometryStore.recomputeDeterministicRelations();
    geometryStore.bumpSceneRevision();
    renderAll();
  }

  clearDragState();
  clearCompositePreview();
  clearSnapPreview();
}

function onPointerCancel(evt: PointerEvent) {
  if (isPanning) stopPan(evt);
  const draggedPoint = isDraggingPoint && draggingPointId;
  const draggedShape = Boolean(activeShapeDrag);
  if (draggedPoint) {
    draggingPointId = null;
  }
  if (draggedPoint || draggedShape) {
    geometryStore.recomputeDeterministicRelations();
    geometryStore.bumpSceneRevision();
    renderAll();
  }
  clearDragState();
  clearCompositePreview();
  clearSnapPreview();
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

function segmentsIntersectStrict(a: Vec2, b: Vec2, c: Vec2, d: Vec2): boolean {
  const cross = (p: Vec2, q: Vec2, r: Vec2) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  const onSegment = (p: Vec2, q: Vec2, r: Vec2) =>
    Math.min(p.x, r.x) <= q.x && q.x <= Math.max(p.x, r.x) && Math.min(p.y, r.y) <= q.y && q.y <= Math.max(p.y, r.y);

  const d1 = cross(a, b, c);
  const d2 = cross(a, b, d);
  const d3 = cross(c, d, a);
  const d4 = cross(c, d, b);

  const sharesEndpoint =
    (a.x === c.x && a.y === c.y) ||
    (a.x === d.x && a.y === d.y) ||
    (b.x === c.x && b.y === c.y) ||
    (b.x === d.x && b.y === d.y);
  if (sharesEndpoint) return false;

  const intersect = (d1 === 0 && onSegment(a, c, b)) ||
    (d2 === 0 && onSegment(a, d, b)) ||
    (d3 === 0 && onSegment(c, a, d)) ||
    (d4 === 0 && onSegment(c, b, d)) ||
    (d1 > 0) !== (d2 > 0) && (d3 > 0) !== (d4 > 0);

  return intersect;
}

function wouldCreateSelfIntersection(next: Vec2, closing: boolean): boolean {
  if (pendingCompositePoints.length < 2) return false;

  const verts: Vec2[] = [];
  for (const meta of pendingCompositePoints) {
    const pt = geometryStore.scene.points[meta.id];
    if (pt) verts.push({ x: pt.x, y: pt.y });
  }
  if (verts.length < 2) return false;

  const newStart = verts[verts.length - 1];
  const newEnd = closing ? verts[0] : next;

  for (let i = 0; i < verts.length - 1; i++) {
    const a = verts[i];
    const b = verts[i + 1];

    const isAdjacentToNew = i === verts.length - 2 || (closing && i === 0);
    if (isAdjacentToNew) continue;

    if (segmentsIntersectStrict(a, b, newStart, newEnd)) return true;
  }

  return false;
}
</script>
