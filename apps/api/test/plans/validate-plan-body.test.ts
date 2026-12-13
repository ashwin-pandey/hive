import { describe, it, expect } from 'vitest';
import { validatePlanBody } from '../../src/plans/validate-plan-body';
import { fakeGraph } from '../helpers/make-deps';
import { planExample } from '../helpers/fixtures';
import { makePlanBody } from '../helpers/rows';

describe('validatePlanBody', () => {
  it.each(['plan-valid-single', 'plan-valid-three', 'plan-valid-six'])('returns no errors for %s', (name) => {
    expect(validatePlanBody(planExample(name), fakeGraph)).toEqual([]);
  });
  it('returns schema errors with a dotted field path (missing contract on task index 1)', () => {
    const errors = validatePlanBody(planExample('plan-invalid-missing-contract'), fakeGraph);
    expect(errors.length).toBeGreaterThan(0);
    expect(errors.some((e) => e.field === 'tasks.1.contract')).toBe(true);
    expect(errors.every((e) => typeof e.message === 'string' && e.message.length > 0)).toBe(true);
  });
  it('uses the field "body" when the whole value is not an object', () => {
    expect(validatePlanBody('nope', fakeGraph)[0]!.field).toBe('body');
  });
  it('n_duplicate (example plan-invalid-duplicate-n)', () => {
    expect(validatePlanBody(planExample('plan-invalid-duplicate-n'), fakeGraph)).toEqual([
      { field: 'tasks', message: 'n_duplicate: task number 2 is used more than once' },
    ]);
  });
  it('n_not_contiguous', () => {
    const p = makePlanBody();
    p.tasks[1].n = 3; p.tasks[1].deps = [1];
    expect(validatePlanBody(p, fakeGraph)).toEqual([{ field: 'tasks', message: 'n_not_contiguous: task numbers must be 1..2, got 1,3' }]);
  });
  it('dep_unknown (example plan-invalid-unknown-dep)', () => {
    expect(validatePlanBody(planExample('plan-invalid-unknown-dep'), fakeGraph)).toEqual([
      { field: 'tasks', message: 'dep_unknown: task 2 depends on missing task 7' },
    ]);
  });
  it('dep_cycle (example plan-invalid-cycle)', () => {
    expect(validatePlanBody(planExample('plan-invalid-cycle'), fakeGraph)).toEqual([
      { field: 'tasks', message: 'dep_cycle: tasks 1,2,3 depend on each other' },
    ]);
  });
  it('maps overlapCheck conflicts to messages and passes allow and owns_shared to it', () => {
    let seen: any;
    const graph = {
      ...fakeGraph,
      overlapCheck: (input: any) => {
        seen = input;
        return [
          { kind: 'overlap', tasks: [1, 2], globs: ['src/**'] },
          { kind: 'shared_unowned', tasks: [2], globs: ['package.json'] },
          { kind: 'shared_multi_owner', tasks: [1, 2], globs: ['pnpm-lock.yaml'] },
        ];
      },
    };
    const p = makePlanBody();
    p.tasks[1].deps = [];
    p.tasks[0].owns_shared = ['package.json'];
    const errors = validatePlanBody(p, graph);
    expect(errors.map((e) => e.message)).toEqual([
      'scope_overlap: tasks 1 and 2 have no dependency path but their allow globs overlap ("src/**")',
      'shared_unowned: task 2 allows shared file "package.json" but does not list it in owns_shared',
      'shared_multi_owner: shared file "pnpm-lock.yaml" is owned by tasks 1,2; at most one task may own it',
    ]);
    expect(seen.tasks).toEqual([
      { n: 1, deps: [], allow: ['src/a/**'], owns_shared: ['package.json'] },
      { n: 2, deps: [], allow: ['src/b/**'], owns_shared: [] },
    ]);
  });
  it('does not call overlapCheck when dependency errors exist', () => {
    let called = false;
    const graph = { ...fakeGraph, overlapCheck: () => { called = true; return []; } };
    validatePlanBody(planExample('plan-invalid-cycle'), graph);
    expect(called).toBe(false);
  });
});
