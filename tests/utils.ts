// tests/utils.ts
import { vi } from "vitest";

export function createMockCanvasContext() {
  const strokes: Array<{ lineWidth: number; strokeStyle: string }> = [];

  const ctx: any = {
    // state
    lineWidth: 1.5,
    strokeStyle: "",

    // api
    arc: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    fillStyle: "",
    fillRect: vi.fn(),
    fillText: vi.fn(),
    restore: vi.fn(),
    save: vi.fn(),
    fill: vi.fn(),
    setLineDash: vi.fn(),
    closePath: vi.fn(),

    // capture snapshots *at stroke time*
    stroke: vi.fn(() => {
      strokes.push({ lineWidth: ctx.lineWidth, strokeStyle: ctx.strokeStyle });
    }),

    // expose snapshots for tests
    __strokes: strokes,
  };

  return ctx;
}
