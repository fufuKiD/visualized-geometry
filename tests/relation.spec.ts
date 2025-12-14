// tests/relation.spec.ts
import { describe, it, expect } from 'vitest';
import { createRelation } from '../src/core/geometry/relation';

describe('Relation Primitive (FR1.5)', () => {
  it('creates relation with type, relationType and entity ids', () => {
    const relation = createRelation({
      relationType: 'parallel',
      entityIds: ['seg1', 'seg2'],
    });

    expect(relation.type).toBe('relation');
    expect(relation.relationType).toBe('parallel');
    expect(relation.entityIds).toEqual(['seg1', 'seg2']);

    // 自动生成 id
    expect(relation.id).toBeDefined();
    expect(relation.id.startsWith('rel_')).toBe(true);
  });

  it('keeps the provided id when id is given', () => {
    const relation = createRelation({
      id: 'rel_custom_1',
      relationType: 'equal_length',
      entityIds: ['seg1', 'seg2'],
    });

    expect(relation.id).toBe('rel_custom_1');
  });

  it('throws when entityIds list is empty', () => {
    expect(() =>
      createRelation({
        relationType: 'parallel',
        entityIds: [],
      }),
    ).toThrowError('关系的参与实体列表不能为空。');
  });

  it('throws when entityIds is not provided', () => {
    // @ts-expect-error 测试运行时行为
    expect(() => createRelation({ relationType: 'parallel' })).toThrowError(
      '关系的参与实体列表不能为空。',
    );
  });
});
