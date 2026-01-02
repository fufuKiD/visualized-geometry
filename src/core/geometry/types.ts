// src/core/geometry/types.ts

import type { ParsedExpression } from '../expression/expression';

/** 所有几何图元共用的 ID 类型 */
export type GeometryId = string;

/** 图元类型：用字符串字面量，避免运行时枚举依赖 */
export type PrimitiveType =
  | 'point'
  | 'segment'
  | 'circle'
  | 'relation'
  | 'composite';

export interface BasePrimitive {
  id: GeometryId;
  label?: string;
  type: PrimitiveType;
}

/**
 * 点基元：既保留表达式，也保留当前求值后的数值坐标
 */
export interface PointPrimitive extends BasePrimitive {
  type: 'point';
  xExpr: string;
  yExpr: string;
  xEval: ParsedExpression;
  yEval: ParsedExpression;
  x: number;
  y: number;
  /** 来源标记：用户/自动交点/AI 等，便于自动清理 */
  source?: string;
}

/**
 * 线段：通过两个点的 ID 进行连接
 */
export type SegmentDrawMode = 'segment' | 'ray' | 'line';
export type SegmentStyle = 'solid' | 'dashed';

export interface SegmentPrimitive extends BasePrimitive {
  type: 'segment';
  startPointId: GeometryId;
  endPointId: GeometryId;
  /** 交互创建时一并生成的点（用于级联删除） */
  /** 可选：交互创建时一并生成的点（仅在未被他处复用时随线段级联删除） */
  ownedPointIds?: GeometryId[];
  /** 可选：样式（实线/虚线等） */
  style?: SegmentStyle;
  /** 可选：绘制形态（线段/射线/直线） */
  drawMode?: SegmentDrawMode;
  /** 可选：辅助线长度因子或元数据 */
  spanFactor?: number;
  /** 来源标记（如 aux/helper/template） */
  source?: string;
}

/**
 * 圆：圆心是一个点，半径是表达式
 */
export interface CirclePrimitive extends BasePrimitive {
  type: 'circle';
  centerPointId: GeometryId;
  radiusExpr: string;
  radiusEval: ParsedExpression;
  radius: number;
  /** 交互创建时一并生成的点（用于级联删除） */
  /** 可选：交互创建时一并生成的点（仅在未被他处复用时随圆级联删除） */
  ownedPointIds?: GeometryId[];
}

/**
 * 关系来源标记：用于区分手动、自动检测、AI、组合派生等来源。
 */
export type RelationSource =
  | 'manual'
  | 'deterministic'
  | 'deterministic-composite'
  | 'ai'
  | 'template'
  | string;

/**
 * 几何关系类型：先用字符串，后面 FR6 再细化也方便
 */
export type RelationType =
  | 'parallel'
  | 'perpendicular'
  | 'equal_length'
  | 'collinear'
  | "concurrent"   // ✅ 新增：支持 FR6 的共点
  | 'concentric'
  | 'tangent';

/**
 * 关系基元：描述若干实体之间的关系
 */
export interface RelationPrimitive extends BasePrimitive {
  type: 'relation';
  relationType: RelationType;
  /** 参与关系的实体 ID 列表，如线段 ID、点 ID 等 */
  entityIds: GeometryId[];
  /** 来源标记：manual / deterministic / deterministic-composite / ai / template / ... */
  source?: RelationSource;
  /** 若关系由某个组合图形派生，记录该组合 ID，便于 UI 展示与导出 */
  compositeId?: GeometryId;
  /** 可选扩展字段，存储额外标签或上下文 */
  meta?: Record<string, unknown>;
}

/**
 * 组合图形：指向一组基元，可以用 template 标记成某种几何结构
 */
export interface CompositeShape extends BasePrimitive {
  type: 'composite';
  /** 子实体 ID 列表（可以是点、线段、圆、关系等） */
  children: GeometryId[];
  /** 是否拥有其点（true 时删除组合会级联删除这些点及其依赖） */
  ownsPoints?: boolean;
  /** 可选：仅删除这些点（子集所有权），若未提供则由 ownsPoints 决定是否删除所有点 */
  ownedPointIds?: GeometryId[];
  /** 可选：组合图形模板标识，如 "right_triangle" / "isosceles_triangle" 等 */
  templateKey?: string;
  /** 可选：记录模板参数，便于属性面板展示与复现 */
  templateParams?: Record<string, number>;
}

/** 统一的图元并集类型 */
export type GeometryPrimitive =
  | PointPrimitive
  | SegmentPrimitive
  | CirclePrimitive
  | RelationPrimitive
  | CompositeShape;

/* ========= 兼容旧代码的别名（为了解决 VSCode 那一堆 no exported member 的报错） ========= */

/** 旧版本里常用的各种 Id 别名 */
export type PointId = GeometryId;
export type SegmentId = GeometryId;
export type CircleId = GeometryId;
export type RelationId = GeometryId;
export type CompositeId = GeometryId;

/** 旧版本里可能用到的类型别名 */
export type Point = PointPrimitive;
export type Segment = SegmentPrimitive;
export type Circle = CirclePrimitive;
export type Relation = RelationPrimitive;
export type CompositeType = CompositeShape;
export type Composite = CompositeShape;

/** 场景：用字典存储，便于按 id 快速索引 */
export interface GeometryScene {
  points: Record<GeometryId, PointPrimitive>;
  segments: Record<GeometryId, SegmentPrimitive>;
  circles: Record<GeometryId, CirclePrimitive>;
  relations: Record<GeometryId, RelationPrimitive>;
  composites: Record<GeometryId, CompositeShape>;
}
