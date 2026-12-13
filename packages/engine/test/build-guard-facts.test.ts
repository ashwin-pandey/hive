import { describe, it, expect } from 'vitest';
import { createTestEnv } from '../src/testing/test-env';
import { seedRun, seedTask, seedSession, seedDep } from '../src/testing/seed';
import { buildGuardFacts } from '../src/build-guard-facts';

describe('buildGuardFacts', () => {
  it('copies counters from the task and the run, and uses params for can_dispatch and plan_valid', () => {
    const env = createTestEnv();
    seedRun(env.db, { fix_rounds: 1, pause_reason: 'budget', state: 'paused' });
    const task = seedTask(env.db, { n: 1, attempt: 2, infra_attempt: 1, conflict_rounds: 1, format_retries: 1 });
    const f = env.db.tx((t) => buildGuardFacts(t, { task, run: t.getRun('r-000001'), params: { can_dispatch: true, plan_valid: true } }));
    expect(f).toEqual({ attempt: 2, infra_attempt: 1, conflict_rounds: 1, format_retries: 1, fix_rounds: 1, deps_satisfied: true, can_dispatch: true, plan_valid: true, planner_sessions: 0, reaped_sessions: 0, pause_on_limit: false, has_merged_task: false, pause_reason: 'budget' });
  });
  it('can_dispatch and plan_valid default to false', () => {
    const env = createTestEnv();
    seedRun(env.db);
    const task = seedTask(env.db, { n: 1 });
    const f = env.db.tx((t) => buildGuardFacts(t, { task, run: t.getRun('r-000001'), params: {} }));
    expect(f.can_dispatch).toBe(false);
    expect(f.plan_valid).toBe(false);
  });
  it('deps_satisfied is true only when every dependency is merged or skipped', () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'merged' });
    seedTask(env.db, { n: 2, state: 'skipped' });
    seedTask(env.db, { n: 3, state: 'cancelled' });
    const t4 = seedTask(env.db, { n: 4, state: 'blocked' });
    seedDep(env.db, 4, 1);
    seedDep(env.db, 4, 2);
    const ok = env.db.tx((t) => buildGuardFacts(t, { task: t4, run: t.getRun('r-000001'), params: {} }).deps_satisfied);
    expect(ok).toBe(true);
    seedDep(env.db, 4, 3);
    const bad = env.db.tx((t) => buildGuardFacts(t, { task: t4, run: t.getRun('r-000001'), params: {} }).deps_satisfied);
    expect(bad).toBe(false);
  });
  it('counts planner sessions (not reaped ones) of the run and reaped sessions of the task', () => {
    const env = createTestEnv();
    seedRun(env.db, { state: 'planning' });
    const task = seedTask(env.db, { n: 1 });
    seedSession(env.db, { role: 'planner', task_id: null, state: 'closed', exit_reason: 'exited' });
    seedSession(env.db, { role: 'planner', task_id: null, state: 'closed', exit_reason: 'reaped' });
    seedSession(env.db, { role: 'planner', task_id: null, state: 'ended', exit_reason: 'exited' });
    seedSession(env.db, { role: 'builder', state: 'ended', exit_reason: 'reaped' });
    seedSession(env.db, { role: 'builder', state: 'closed', exit_reason: 'reaped' });
    const f = env.db.tx((t) => buildGuardFacts(t, { task, run: t.getRun('r-000001'), params: {} }));
    expect(f.planner_sessions).toBe(2);
    expect(f.reaped_sessions).toBe(2);
  });
  it('reads pause_on_limit from settings and has_merged_task from the run tasks', () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'merged' });
    env.db.tables.settings.pause_run_on_limit = true;
    const f = env.db.tx((t) => buildGuardFacts(t, { task: null, run: t.getRun('r-000001'), params: {} }));
    expect(f.pause_on_limit).toBe(true);
    expect(f.has_merged_task).toBe(true);
    expect(f.attempt).toBe(0);
    expect(f.deps_satisfied).toBe(true);
    expect(f.reaped_sessions).toBe(0);
  });
  it('a null run gives zero run facts', () => {
    const env = createTestEnv();
    const f = env.db.tx((t) => buildGuardFacts(t, { task: null, run: null, params: {} }));
    expect(f.planner_sessions).toBe(0);
    expect(f.has_merged_task).toBe(false);
    expect(f.pause_reason).toBeNull();
    expect(f.fix_rounds).toBe(0);
  });
});
