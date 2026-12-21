import { describe, it, expect } from 'vitest';
import { planBodySchema } from '../../src/plans/plan-body-schema';
import { planExample } from '../helpers/fixtures';
import { makePlanBody } from '../helpers/rows';

describe('planBodySchema', () => {
  it.each(['plan-valid-single', 'plan-valid-three', 'plan-valid-six'])('accepts the example %s', (name) => {
    expect(planBodySchema.safeParse(planExample(name)).success).toBe(true);
  });
  it('rejects the example with a missing contract', () => {
    const r = planBodySchema.safeParse(planExample('plan-invalid-missing-contract'));
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues.some((i) => i.path.join('.') === 'tasks.1.contract')).toBe(true);
  });
  it('rejects an empty task list and unknown properties at any level', () => {
    expect(planBodySchema.safeParse({ tasks: [] }).success).toBe(false);
    expect(planBodySchema.safeParse({ tasks: makePlanBody().tasks, extra: 1 }).success).toBe(false);
    const withExtra = makePlanBody();
    withExtra.tasks[0].surprise = true;
    expect(planBodySchema.safeParse(withExtra).success).toBe(false);
  });
  it('rejects paths with .. or a leading slash and whitespace in a glob', () => {
    for (const bad of ['../x', '/abs/x', 'a b']) {
      const p = makePlanBody();
      p.tasks[0].contract.scope.allow = [bad];
      expect(planBodySchema.safeParse(p).success).toBe(false);
    }
  });
  it('rejects a check with an empty expect, a bad id, an empty argv and a timeout of 0 or 3601', () => {
    const mutate = (fn: (c: any) => void) => { const p = makePlanBody(); fn(p.tasks[0].contract.checks[0]); return planBodySchema.safeParse(p).success; };
    expect(mutate((c) => { c.expect = {}; })).toBe(false);
    expect(mutate((c) => { c.id = 'Bad Id'; })).toBe(false);
    expect(mutate((c) => { c.argv = []; })).toBe(false);
    expect(mutate((c) => { c.timeout_s = 0; })).toBe(false);
    expect(mutate((c) => { c.timeout_s = 3601; })).toBe(false);
    expect(mutate((c) => { c.expect = { stdout_contains: 'ok' }; })).toBe(true);
  });
  it('rejects n of 0 or 251 and more than 250 tasks', () => {
    const p0 = makePlanBody(); p0.tasks[0].n = 0;
    const p61 = makePlanBody(); p61.tasks[0].n = 251;
    expect(planBodySchema.safeParse(p0).success).toBe(false);
    expect(planBodySchema.safeParse(p61).success).toBe(false);
    const many = { tasks: Array.from({ length: 251 }, (_, i) => ({ ...makePlanBody().tasks[0], n: (i % 250) + 1 })) };
    expect(planBodySchema.safeParse(many).success).toBe(false);
  });
});
