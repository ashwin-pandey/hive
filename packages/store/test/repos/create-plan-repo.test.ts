import { describe, expect, it } from 'vitest';
import { createPlanRepo } from '../../src/repos/create-plan-repo';
import { makePlan, makeRun, openRaw, seed } from '../helpers/fixtures';

const body = { tasks: [{ n: 1, title: 'a', phase: '', description: 'd', deps: [], owns_shared: [], contract: { scope: { allow: ['src/**'], deny: [] }, protected: [], creates: [], allow_empty: false, checks: [] } }] };

function setup() {
  const raw = openRaw();
  seed(raw, 'run', makeRun());
  seed(raw, 'run', makeRun({ id: 'r-4kx9m3' as never }));
  return { raw, repo: createPlanRepo(raw) };
}

describe('createPlanRepo', () => {
  it('insertPlan then getPlanByVersion round-trips the body as an object', () => {
    const { repo } = setup();
    const plan = makePlan({ body, approved_at: 77 });
    repo.insertPlan(plan);
    expect(repo.getPlanByVersion('r-4kx9m2' as never, 1)).toEqual(plan);
  });

  it('getLatestPlan returns the highest version of that run; null when the run has no plan', () => {
    const { repo } = setup();
    repo.insertPlan(makePlan({ id: 'r-4kx9m2.v2' as never, version: 2 }));
    repo.insertPlan(makePlan({ id: 'r-4kx9m2.v1' as never, version: 1 }));
    repo.insertPlan(makePlan({ id: 'r-4kx9m3.v1' as never, run_id: 'r-4kx9m3' as never, version: 1 }));
    repo.insertPlan(makePlan({ id: 'r-4kx9m2.v10' as never, version: 10 }));
    expect(repo.getLatestPlan('r-4kx9m2' as never)?.id).toBe('r-4kx9m2.v10');
    expect(repo.getLatestPlan('r-4kx9m3' as never)?.version).toBe(1);
    expect(setup().repo.getLatestPlan('r-4kx9m2' as never)).toBeNull();
  });

  it('listPlans returns the plans of the run by version ascending (10 after 2)', () => {
    const { repo } = setup();
    for (const v of [10, 2, 1]) repo.insertPlan(makePlan({ id: `r-4kx9m2.v${v}` as never, version: v }));
    expect(repo.listPlans('r-4kx9m2' as never).map((p) => p.version)).toEqual([1, 2, 10]);
    expect(repo.listPlans('r-4kx9m3' as never)).toEqual([]);
  });

  it('getPlanByVersion returns null for a missing version', () => {
    const { repo } = setup();
    repo.insertPlan(makePlan());
    expect(repo.getPlanByVersion('r-4kx9m2' as never, 2)).toBeNull();
  });

  it('insertPlan throws on a duplicate (run, version) and on an unknown run', () => {
    const { repo } = setup();
    repo.insertPlan(makePlan());
    expect(() => repo.insertPlan(makePlan({ id: 'r-4kx9m2.v9' as never }))).toThrow();
    expect(() => repo.insertPlan(makePlan({ id: 'r-zzzzzz.v1' as never, run_id: 'r-zzzzzz' as never }))).toThrow();
  });
});
