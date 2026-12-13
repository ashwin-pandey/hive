import { describe, it, expect } from 'vitest';
import type { NestedApply, EffectFn } from '../src/effect-types';
import type { EffectRegistry } from '../src/run-effects';
import { createTestEnv } from '../src/testing/test-env';
import { seedRun, seedTask } from '../src/testing/seed';
import { applyRunIn } from '../src/apply-run-in';
import { CasFailure } from '../src/cas-failure';

const noop: EffectFn = () => undefined;
function makeReg(overrides: Record<string, EffectFn> = {}, order: string[] = []): EffectRegistry {
  return new Proxy({} as EffectRegistry, { get: (_t, k: string) => (ec) => { order.push(k + (ec.suffix ? ':' + ec.suffix : '')); (overrides[k] ?? noop)(ec); } });
}
const nested = {} as NestedApply;
const go = (env: ReturnType<typeof createTestEnv>, reg: EffectRegistry, ev: string, from: 'running' | 'paused' | 'finishing' | 'planning', params = {}) =>
  env.db.tx((t) => applyRunIn({ t, ctx: env.ctx, reg, nested }, 'r-000001', ev, { expected_from: from, params }));

describe('applyRunIn', () => {
  it('pause: running to paused, set_pause_reason:user gets its suffix, event carries the new pause_reason', () => {
    const env = createTestEnv();
    seedRun(env.db);
    const order: string[] = [];
    const reg = makeReg({ set_pause_reason: (ec) => { ec.patch.pause_reason = ec.suffix as 'user'; } }, order);
    expect(go(env, reg, 'pause', 'running')).toMatchObject({ applied: true, from: 'running', to: 'paused' });
    expect(env.db.tables.runs.get('r-000001')).toMatchObject({ state: 'paused', pause_reason: 'user', updated_at: 1800000000000 });
    expect(order).toEqual(['set_pause_reason:user']);
    expect(env.db.tables.events.filter((e) => e.kind === 'run.state_changed')[0]).toMatchObject({ run_id: 'r-000001', task_id: null, session_id: null, payload: { from: 'running', to: 'paused', event: 'pause', pause_reason: 'user' } });
  });
  it('final_check_fail increments fix_rounds while fix_rounds_left holds, then pauses with no increment', () => {
    const env = createTestEnv();
    seedRun(env.db, { state: 'finishing', fix_rounds: 1 });
    const reg = makeReg();
    expect(go(env, reg, 'final_check_fail', 'finishing')).toMatchObject({ applied: true, to: 'running' });
    expect(env.db.tables.runs.get('r-000001')!.fix_rounds).toBe(2);
    env.db.tables.runs.get('r-000001')!.state = 'finishing';
    expect(go(env, reg, 'final_check_fail', 'finishing')).toMatchObject({ applied: true, to: 'paused' });
    expect(env.db.tables.runs.get('r-000001')!.fix_rounds).toBe(2);
  });
  it('all_tasks_terminal needs a merged task for finishing, else the run fails', () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'cancelled' });
    expect(go(env, makeReg(), 'all_tasks_terminal', 'running')).toMatchObject({ applied: true, to: 'failed' });
    const env2 = createTestEnv();
    seedRun(env2.db);
    seedTask(env2.db, { n: 1, state: 'merged' });
    expect(go(env2, makeReg(), 'all_tasks_terminal', 'running')).toMatchObject({ applied: true, to: 'finishing' });
  });
  it('plan_failed stays in planning while fewer than 3 non-reaped planner sessions exist', () => {
    const env = createTestEnv();
    seedRun(env.db, { state: 'planning' });
    expect(go(env, makeReg(), 'plan_failed', 'planning')).toMatchObject({ applied: true, to: 'planning' });
  });
  it('cas, no_transition and missing results', () => {
    const env = createTestEnv();
    seedRun(env.db);
    const reg = makeReg();
    expect(go(env, reg, 'resume', 'paused')).toEqual({ applied: false, reason: 'cas' });
    expect(go(env, reg, 'resume', 'running')).toEqual({ applied: false, reason: 'no_transition' });
    expect(env.db.tx((t) => applyRunIn({ t, ctx: env.ctx, reg, nested }, 'r-000009', 'pause', { expected_from: 'running' }))).toEqual({ applied: false, reason: 'missing' });
    expect(env.db.tables.events.length).toBe(0);
  });
  it('a zero-row update throws CasFailure', () => {
    const env = createTestEnv();
    seedRun(env.db);
    const reg = makeReg({ set_pause_reason: (ec) => { ec.t.updateRun('r-000001', 'running', { state: 'cancelled' }); } });
    expect(() => go(env, reg, 'pause', 'running')).toThrow(CasFailure);
    expect(env.db.tables.runs.get('r-000001')!.state).toBe('running');
  });
});
