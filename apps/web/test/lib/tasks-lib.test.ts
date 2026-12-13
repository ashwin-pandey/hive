import { describe, expect, it } from 'vitest';
import { phasesOf } from '../../src/lib/phases-of';
import { filterByPhase } from '../../src/lib/filter-by-phase';
import { depsLabel } from '../../src/lib/deps-label';
import { stateFromFixture } from '../helpers/state-from-fixture';
import type { Task } from '../../src/api/types';

const tasks = (): Task[] => Object.values(stateFromFixture('running').tasks).sort((a, b) => a.n - b.n);
const mk = (n: number, phase: string, deps: string[] = []): Task => ({ ...tasks()[0]!, id: 'r-4kx9m2.t' + n, n, phase, deps });

describe('phasesOf', () => {
  it('lists distinct phases in order of their smallest task number, with counts', () => {
    expect(phasesOf(tasks())).toEqual([
      { slug: 'backend', label: 'Backend', count: 2 }, { slug: 'docs', label: 'Docs', count: 1 }, { slug: 'tests', label: 'Tests', count: 1 },
    ]);
  });
  it('orders by smallest n even when the input is shuffled', () => {
    const list = [mk(4, 'Z'), mk(1, 'B'), mk(3, 'A'), mk(2, 'B')];
    expect(phasesOf(list).map((p) => p.slug)).toEqual(['b', 'a', 'z']);
  });
  it('puts empty-phase tasks in the other tab', () => {
    expect(phasesOf([mk(1, ''), mk(2, 'Docs')])).toEqual([{ slug: 'other', label: 'Other', count: 1 }, { slug: 'docs', label: 'Docs', count: 1 }]);
  });
  it('has no other tab when every task has a phase, and no tabs for no tasks', () => {
    expect(phasesOf(tasks()).some((p) => p.slug === 'other')).toBe(false);
    expect(phasesOf([])).toEqual([]);
  });
  it('groups labels that share a slug', () => {
    expect(phasesOf([mk(1, 'Phase 2'), mk(2, 'phase-2')])).toEqual([{ slug: 'phase-2', label: 'Phase 2', count: 2 }]);
  });
});

describe('filterByPhase', () => {
  it('all returns every task', () => {
    expect(filterByPhase(tasks(), 'all')).toHaveLength(4);
  });
  it('filters by slug', () => {
    expect(filterByPhase(tasks(), 'backend').map((t) => t.n)).toEqual([1, 2]);
  });
  it('other matches empty phases', () => {
    expect(filterByPhase([mk(1, ''), mk(2, 'Docs')], 'other').map((t) => t.n)).toEqual([1]);
  });
  it('an unknown slug matches nothing', () => {
    expect(filterByPhase(tasks(), 'nope')).toEqual([]);
  });
});

describe('depsLabel', () => {
  it('lists dependencies as t-numbers in ascending order', () => {
    expect(depsLabel(mk(5, 'x', ['r-4kx9m2.t3', 'r-4kx9m2.t1']))).toBe('after t1, t3');
  });
  it('shows a single dependency', () => {
    expect(depsLabel(tasks()[1]!)).toBe('after t1');
  });
  it('shows a dash for no dependencies', () => {
    expect(depsLabel(tasks()[0]!)).toBe('-');
  });
  it('sorts numerically, not alphabetically', () => {
    expect(depsLabel(mk(12, 'x', ['r-4kx9m2.t10', 'r-4kx9m2.t2']))).toBe('after t2, t10');
  });
});
