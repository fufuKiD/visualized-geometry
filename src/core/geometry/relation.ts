// src/core/geometry/relation.ts
import type {
  Relation,
  RelationId,
  GeometryId,
  RelationType,
  RelationSource,
} from './types';

export interface RelationInit {
  id?: RelationId;
  label?: string;
  relationType: RelationType;
  entityIds: GeometryId[];
  source?: RelationSource;
  compositeId?: GeometryId;
  meta?: Record<string, unknown>;
}

function createRelationId(): RelationId {
  return `rel_${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * 创建几何关系：
 * - relationType 为关系类型
 * - entityIds 为参与关系的实体 ID 列表（至少两个更合理）
 */
export function createRelation(init: RelationInit): Relation {
  const entityIds = init.entityIds ?? [];

  if (!Array.isArray(entityIds) || entityIds.length === 0) {
    throw new Error('关系的参与实体列表不能为空。');
  }

  return {
    id: init.id ?? createRelationId(),
    label: init.label,
    type: 'relation',
    relationType: init.relationType,
    entityIds: [...entityIds],
    source: init.source,
    compositeId: init.compositeId,
    meta: init.meta,
  };
}
