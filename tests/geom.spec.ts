// tests/geom.spec.ts
import { describe, it, expect } from "vitest";
import {
  worldToScreen,
  screenToWorld,
  panByPixels,
  zoomAt,
  clampZoom,
} from "../src/canvas/utils/geom";
import type { ViewState, Vec2 } from "../src/canvas/types";

describe("Geometry Utils - worldToScreen / screenToWorld / pan / zoom (FR3.2)", () => {
  const baseView: ViewState = {
    center: { x: 0, y: 0 },
    zoom: 100,
    viewport: {
      width: 800,
      height: 600,
    },
  };

  it("worldToScreen should convert world coordinates to screen coordinates correctly", () => {
    const point: Vec2 = { x: 10, y: 20 };
    const screenPoint = worldToScreen(baseView, point);

    expect(screenPoint.x).toBeCloseTo(800 / 2 + 10 * 100, 5);
    expect(screenPoint.y).toBeCloseTo(600 / 2 - 20 * 100, 5); // y 翻转
  });

  it("screenToWorld should convert screen coordinates to world coordinates correctly", () => {
    const screenPoint = { x: 400, y: 300 }; // 画布中心
    const worldPoint = screenToWorld(baseView, screenPoint);

    expect(worldPoint.x).toBeCloseTo(0, 5);
    expect(worldPoint.y).toBeCloseTo(0, 5);
  });

  it("screenToWorld should correctly invert the worldToScreen conversion", () => {
    const point: Vec2 = { x: 10, y: 20 };
    const screenPoint = worldToScreen(baseView, point);
    const backToWorld = screenToWorld(baseView, screenPoint);

    expect(backToWorld.x).toBeCloseTo(point.x, 5);
    expect(backToWorld.y).toBeCloseTo(point.y, 5);
  });

  it("panByPixels should move the view center in world space according to pixel delta", () => {
    const deltaPx: Vec2 = { x: 100, y: 50 };
    const next = panByPixels(baseView, deltaPx);

    // x：往右拖动 100 像素，相当于 center.x 减少 1 个 world 单位
    expect(next.center.x).toBeCloseTo(baseView.center.x - 100 / baseView.zoom, 5);
    // y：往下拖动 50 像素，相当于 center.y 增加 0.5 个 world 单位
    expect(next.center.y).toBeCloseTo(baseView.center.y + 50 / baseView.zoom, 5);

    // 其他字段不变
    expect(next.zoom).toBe(baseView.zoom);
    expect(next.viewport).toEqual(baseView.viewport);
  });

  it("clampZoom should respect min and max limits", () => {
    expect(clampZoom(5, 10, 2000)).toBe(10);       // 小于 min → clamp 到 min
    expect(clampZoom(5000, 10, 2000)).toBe(2000);  // 大于 max → clamp 到 max
    expect(clampZoom(100, 10, 2000)).toBe(100);    // 范围内保持不变
  });

  it("zoomAt should keep the world point under the anchor screen position stable", () => {
    const anchorScreen = { x: 500, y: 320 };
    const factor = 2;

    const worldBefore = screenToWorld(baseView, anchorScreen);
    const zoomedView = zoomAt(baseView, factor, anchorScreen);
    const worldAfter = screenToWorld(zoomedView, anchorScreen);

    expect(worldAfter.x).toBeCloseTo(worldBefore.x, 5);
    expect(worldAfter.y).toBeCloseTo(worldBefore.y, 5);
    expect(zoomedView.zoom).toBeCloseTo(baseView.zoom * factor, 5);
  });
});
