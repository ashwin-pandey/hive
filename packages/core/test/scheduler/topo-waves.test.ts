import { describe, expect, it } from 'vitest';
import { topoWaves } from '../../src/scheduler/topo-waves';
import type { GraphNode } from '../../src/types';

const g = (rows: Array<[number, number[]]>): GraphNode[] => rows.map(([n, deps]) => ({ n, deps }));

describe('topoWaves', () => {
  it('groups a diamond into waves', () => {
    expect(topoWaves(g([[1, []], [2, [1]], [3, [1]], [4, [2, 3]], [5, []]]))).toEqual({
      ok: true,
      waves: [[1, 5], [2, 3], [4]],
    });
  });

  it('returns no waves for empty input', () => {
    expect(topoWaves([])).toEqual({ ok: true, waves: [] });
  });

  it('reports the cycles and no waves when a cycle exists', () => {
    expect(topoWaves(g([[1, [2]], [2, [1]], [3, []]]))).toEqual({ ok: false, cycles: [[1, 2]] });
  });

  it('ignores unknown dependencies and sorts each wave', () => {
    expect(topoWaves(g([[2, [9]], [1, []]]))).toEqual({ ok: true, waves: [[1, 2]] });
  });

  it('reports a self-loop as a cycle', () => {
    expect(topoWaves(g([[1, [1]]]))).toEqual({ ok: false, cycles: [[1]] });
  });

  it('puts a long chain one node per wave', () => {
    expect(topoWaves(g([[3, [2]], [2, [1]], [1, []]]))).toEqual({ ok: true, waves: [[1], [2], [3]] });
  });
});
