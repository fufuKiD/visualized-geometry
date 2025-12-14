// tests/composite.spec.ts
import { describe, it, expect } from 'vitest';
import { createComposite } from '../src/core/geometry/composite';

describe('Composite Shape (FR1.4)', () => {
  it('creates composite shape with children and optional templateKey', () => {
    const composite = createComposite({
      children: ['p1', 's1', 'c1'],
      templateKey: 'right_triangle',
    });

    expect(composite.type).toBe('composite');
    expect(composite.children).toEqual(['p1', 's1', 'c1']);
    expect(composite.templateKey).toBe('right_triangle');

    // 自动生成 id
    expect(composite.id).toBeDefined();
    expect(composite.id.startsWith('cmp_')).toBe(true);
  });

  it('keeps the provided id when id is given', () => {
    const composite = createComposite({
      id: 'cmp_custom_1',
      children: ['p1', 's1'],
    });

    expect(composite.id).toBe('cmp_custom_1');
  });

  it('throws when children list is empty', () => {
    expect(() =>
      createComposite({
        children: [],
      }),
    ).toThrowError('组合图形的子实体列表不能为空。');
  });

  it('throws when children is not provided', () => {
    // @ts-expect-error 测试运行时行为
    expect(() => createComposite({})).toThrowError(
      '组合图形的子实体列表不能为空。',
    );
  });
});
