// src/core/geometry/composite.ts
import type {
  CompositeShape,
  CompositeId,
  GeometryId,
} from "./types";

export interface CompositeInit {
  id?: CompositeId;
  label?: string;
  /** 子实体 ID 列表（可以是点、线段、圆、关系等） */
  children: GeometryId[];
  /** 组合是否拥有其点，true 时删除组合会级联删除这些点及其依赖 */
  ownsPoints?: boolean;
  /** 可选：仅删除指定的点（子集所有权）；若不提供则由 ownsPoints 决定是否删除全部点 */
  ownedPointIds?: GeometryId[];
  /** 可选：组合图形模板标识，如 "right_triangle" / "isosceles_triangle" 等 */
  templateKey?: string;
  /** 可选：模板参数，便于展示与导出 */
  templateParams?: Record<string, number>;
}

function createCompositeId(): CompositeId {
  return `cmp_${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * 创建组合图形：
 * - children 必须存在且非空
 */
export function createComposite(init: CompositeInit): CompositeShape {
  const children = init.children ?? [];

  if (!Array.isArray(children) || children.length === 0) {
    throw new Error("组合图形的子实体列表不能为空。");
  }

  return {
    id: init.id ?? createCompositeId(),
    label: init.label,
    type: "composite",
    children: [...children],
    ownsPoints: init.ownsPoints ?? false,
    ownedPointIds: init.ownedPointIds ? [...init.ownedPointIds] : undefined,
    templateKey: init.templateKey,
    templateParams: init.templateParams,
  };
}
