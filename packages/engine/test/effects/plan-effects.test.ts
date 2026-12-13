import { describe, it, expect } from 'vitest';
import { createTestEnv } from '../../src/testing/test-env';
import { makeEffectCtx } from '../../src/testing/make-effect-ctx';
import { seedRun, defaultContract, T0 } from '../../src/testing/seed';
import { savePlan } from '../../src/effects/save-plan';
import { createTasks } from '../../src/effects/create-tasks';

const body = { tasks: [
  { n: 1, title: 'Core', phase: 'core', description: 'Build core', deps: [], owns_shared: [], contract: defaultContract() },
  { n: 2, title: 'API', phase: 'api', description: 'Build api', deps: [1], owns_shared: [], contract: defaultContract() },
] };
const plan = (version: number) => ({ id: `r-000001.v${version}` as const, run_id: 'r-000001' as const, version, body, created_at: 1, approved_at: null });

describe('savePlan', () => {
  it('inserts version 1 and a plan.saved event', () => {
    const env = createTestEnv();
    seedRun(env.db, { state: 'planning' });
    env.db.tx((t) => { savePlan(makeEffectCtx(env, t, { machine: 'run', task: null, params: { plan_body: body } })); });
    expect(env.db.tables.plans.get('r-000001.v1')).toEqual({ id: 'r-000001.v1', run_id: 'r-000001', version: 1, body, created_at: T0, approved_at: null });
    expect(env.db.tables.events).toEqual([expect.objectContaining({ kind: 'plan.saved', run_id: 'r-000001', task_id: null, session_id: null, payload: { plan_id: 'r-000001.v1', version: 1, task_count: 2 } })]);
  });
  it('uses max(version) + 1 and throws without plan_body', () => {
    const env = createTestEnv();
    seedRun(env.db, { state: 'planning' });
    env.db.tables.plans.set('r-000001.v1', plan(1));
    env.db.tables.plans.set('r-000001.v2', plan(2));
    env.db.tx((t) => { savePlan(makeEffectCtx(env, t, { machine: 'run', task: null, params: { plan_body: body } })); });
    expect(env.db.tables.plans.has('r-000001.v3')).toBe(true);
    env.db.tx((t) => { expect(() => savePlan(makeEffectCtx(env, t, { machine: 'run', task: null }))).toThrow('plan_body missing'); });
  });
});
describe('createTasks', () => {
  it('creates a task per plan task (ready without deps, blocked with deps), deps rows and plan.approved', () => {
    const env = createTestEnv();
    seedRun(env.db, { state: 'awaiting_approval', session_budget: null });
    env.db.tables.plans.set('r-000001.v1', plan(1));
    env.db.tx((t) => { createTasks(makeEffectCtx(env, t, { machine: 'run', task: null })); });
    const t1 = env.db.tables.tasks.get('r-000001.t1')!;
    const t2 = env.db.tables.tasks.get('r-000001.t2')!;
    expect(t1).toEqual({ id: 'r-000001.t1', run_id: 'r-000001', n: 1, title: 'Core', phase: 'core', description: 'Build core', contract_json: JSON.stringify(defaultContract()), state: 'ready', wait_reason: null, wait_until: null, needs_reason: null, attempt: 0, infra_attempt: 0, conflict_rounds: 0, format_retries: 0, last_failure: null, guidance: null, branch: null, base_sha: null, merged_sha: null, created_at: T0, updated_at: T0 });
    expect(t2.state).toBe('blocked');
    expect(env.db.tables.taskDeps).toEqual([{ task_id: 'r-000001.t2', depends_on: 'r-000001.t1' }]);
    expect(env.db.tables.events).toEqual([expect.objectContaining({ kind: 'plan.approved', run_id: 'r-000001', payload: { plan_id: 'r-000001.v1', version: 1, task_count: 2, session_budget: 16 } })]);
  });
  it('throws when the run has no plan', () => {
    const env = createTestEnv();
    seedRun(env.db, { state: 'awaiting_approval' });
    env.db.tx((t) => { expect(() => createTasks(makeEffectCtx(env, t, { machine: 'run', task: null }))).toThrow('no plan'); });
  });
});
