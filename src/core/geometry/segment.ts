// src/core/geometry/segment.ts

import type {
  GeometryId,
  SegmentPrimitive,
  PointPrimitive,
} from './types';

export interface SegmentInit {
  id?: GeometryId;
  label?: string;
  startPointId: GeometryId;
  endPointId: GeometryId;
}

/**
 * 简单 ID 生成，可以与 point 共享实现，这里直接写一份也行
 */
function createGeometryId(prefix: string = 'g'): GeometryId {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * 创建线段，基本只检查两端点不是同一个 ID
 */
export function createSegment(init: SegmentInit): SegmentPrimitive {
  if (init.startPointId === init.endPointId) {
    throw new Error('线段的两个端点不能为同一个点。');
  }

  const id = init.id ?? createGeometryId('seg');

  return {
    id,
    label: init.label,
    type: 'segment',
    startPointId: init.startPointId,
    endPointId: init.endPointId,
  };
}

/**
 * 计算线段长度（基于当前点坐标）
 */
export function computeSegmentLength(
  segment: SegmentPrimitive,
  points: Record<GeometryId, PointPrimitive>
): number {
  const p1 = points[segment.startPointId];
  const p2 = points[segment.endPointId];

  if (!p1 || !p2) {
    throw new Error('计算线段长度时找不到对应的端点。');
  }

  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  return Math.hypot(dx, dy);
}
