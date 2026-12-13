import { describe, expect, it } from 'vitest';
import { unknownDeps } from '../../src/scheduler/unknown-deps';
import type { GraphNode } from '../../src/types';

const g = (rows: Array<[number, number[]]>): GraphNode[] => rows.map(([n, deps]) => ({ n, deps }));

describe('unknownDeps', () => {
  it('lists each dependency that is not a node, sorted by n then dep', () => {
    expect(unknownDeps(g([[1, [9]], [2, [1, 7]]]))).toEqual([{ n: 1, dep: 9 }, { n: 2, dep: 7 }]);
  });

  it('returns [] when every dependency exists', () => {
    expect(unknownDeps(g([[1, []], [2, [1]]]))).toEqual([]);
  });

  it('returns [] for empty input', () => {
    expect(unknownDeps([])).toEqual([]);
  });

  it('sorts by n first even when the input is unsorted', () => {
    expect(unknownDeps(g([[3, [8, 5]], [1, [4]]]))).toEqual([
      { n: 1, dep: 4 },
      { n: 3, dep: 5 },
      { n: 3, dep: 8 },
    ]);
  });

  it('treats a self-dependency on an existing node as known', () => {
    expect(unknownDeps(g([[1, [1]]]))).toEqual([]);
  });
});
