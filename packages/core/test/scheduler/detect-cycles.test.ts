import { describe, expect, it } from 'vitest';
import { detectCycles } from '../../src/scheduler/detect-cycles';
import type { GraphNode } from '../../src/types';

const g = (rows: Array<[number, number[]]>): GraphNode[] => rows.map(([n, deps]) => ({ n, deps }));

describe('detectCycles', () => {
  it('returns [] for an acyclic chain', () => {
    expect(detectCycles(g([[1, []], [2, [1]], [3, [2]]]))).toEqual([]);
  });

  it('finds one three-node cycle and ignores the free node', () => {
    expect(detectCycles(g([[1, [3]], [2, [1]], [3, [2]], [4, []]]))).toEqual([[1, 2, 3]]);
  });

  it('reports a self-loop and a two-node cycle, sorted by first element', () => {
    expect(detectCycles(g([[1, [1]], [2, []], [3, [4]], [4, [3]]]))).toEqual([[1], [3, 4]]);
  });

  it('ignores dependencies on tasks that are not nodes', () => {
    expect(detectCycles(g([[1, [9]]]))).toEqual([]);
  });

  it('returns [] for empty input', () => {
    expect(detectCycles([])).toEqual([]);
  });

  it('does not depend on input order and sorts the cycle list', () => {
    expect(detectCycles(g([[6, [5]], [5, [6]], [2, [1]], [1, [2]]]))).toEqual([[1, 2], [5, 6]]);
  });

  it('keeps a tail node that only points into a cycle out of the result', () => {
    expect(detectCycles(g([[3, [2]], [2, [1]], [1, [2]]]))).toEqual([[1, 2]]);
  });

  it('merges overlapping loops into one component', () => {
    expect(detectCycles(g([[1, [2]], [2, [3]], [3, [1, 2]]]))).toEqual([[1, 2, 3]]);
  });

  it('does not change its input', () => {
    const nodes = g([[1, [2]], [2, [1]]]);
    detectCycles(nodes);
    expect(nodes).toEqual([{ n: 1, deps: [2] }, { n: 2, deps: [1] }]);
  });
});
