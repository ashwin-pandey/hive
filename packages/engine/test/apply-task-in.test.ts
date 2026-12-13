import { describe, it, expect } from 'vitest';
import type { NestedApply } from '../src/effect-types';
import type { EffectFn } from '../src/effect-types';
import type { EffectRegistry } from '../src/run-effects';
import { createTestEnv } from '../src/testing/test-env';
import { seedRun, seedTask, seedDep } from '../src/testing/seed';
import { applyTaskIn } from '../src/apply-task-in';
import { CasFailure } from '../src/cas-failure';

const noop: EffectFn = () => undefined;
function makeReg(overrides: Record<string, EffectFn> = {}, order: string[] = []): EffectRegistry {
  return new Proxy({} as EffectRegistry, { get: (_t, k: string) => (ec) => { order.push(k + (ec.suffix ? ':' + ec.suffix : '')); (overrides[k] ?? noop)(ec); } });
}
const nested = {} as NestedApply;

describe('applyTaskIn', () => {
  it('scenario 3: checks_fail with attempts left goes to ready, increments attempt, runs effects in order, writes one state_changed event', () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'checking' });
    const order: string[] = [];
    const reg = makeReg({ attach_failure_output: (ec) => { ec.patch.last_failure = ec.params.failure_text ?? null; } }, order);
    const r = env.db.tx((t) => applyTaskIn({ t, ctx: env.ctx, reg, nested }, 'r-000001.t1', 'checks_fail', { expected_from: 'checking', params: { failure_text: 'scope: fail' } }));
    expect(r).toMatchObject({ applied: true, from: 'checking', to: 'ready' });
    const row = env.db.tables.tasks.get('r-000001.t1')!;
    expect(row).toMatchObject({ state: 'ready', attempt: 1, last_failure: 'scope: fail', updated_at: 1800000000000 });
    expect(order).toEqual(['record_check_results', 'attach_failure_output']);
    const ev = env.db.tables.events.filter((e) => e.kind === 'task.state_changed');
    expect(ev.length).toBe(1);
    expect(ev[0]).toMatchObject({ run_id: 'r-000001', task_id: 'r-000001.t1', session_id: null, ts: 1800000000000, payload: { from: 'checking', to: 'ready', event: 'checks_fail', attempt: 1, infra_attempt: 0, conflict_rounds: 0, format_retries: 0, needs_reason: null } });
  });
  it('at the attempt cap the second transition applies: needs_you, suffix passed to the effect, needs_reason in the event', () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'checking', attempt: 2 });
    const order: string[] = [];
    const reg = makeReg({ set_needs_reason: (ec) => { ec.patch.needs_reason = ec.suffix as 'attempts_exhausted'; } }, order);
    const r = env.db.tx((t) => applyTaskIn({ t, ctx: env.ctx, reg, nested }, 'r-000001.t1', 'checks_fail', { expected_from: 'checking' }));
    expect(r).toMatchObject({ applied: true, to: 'needs_you' });
    expect(env.db.tables.tasks.get('r-000001.t1')).toMatchObject({ state: 'needs_you', attempt: 3, needs_reason: 'attempts_exhausted' });
    expect(order).toEqual(['record_check_results', 'set_needs_reason:attempts_exhausted']);
    expect((env.db.tables.events[0]!.payload as { needs_reason: string }).needs_reason).toBe('attempts_exhausted');
  });
  it('refuses with cas when the observed state differs, with no_transition for an unknown event, with missing for an unknown task', () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'ready' });
    const reg = makeReg();
    const run = (id: string, ev: string, from: 'ready' | 'building') => env.db.tx((t) => applyTaskIn({ t, ctx: env.ctx, reg, nested }, id as never, ev, { expected_from: from }));
    expect(run('r-000001.t1', 'checks_pass', 'building')).toEqual({ applied: false, reason: 'cas' });
    expect(run('r-000001.t1', 'merge_ok', 'ready')).toEqual({ applied: false, reason: 'no_transition' });
    expect(run('r-000001.t9', 'cancel', 'ready')).toEqual({ applied: false, reason: 'missing' });
    expect(env.db.tables.events.length).toBe(0);
    expect(env.db.tables.tasks.get('r-000001.t1')!.state).toBe('ready');
  });
  it('deps_met needs every dependency merged or skipped (guard deps_satisfied)', () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'building' });
    seedTask(env.db, { n: 2, state: 'blocked' });
    seedDep(env.db, 2, 1);
    const reg = makeReg();
    const go = () => env.db.tx((t) => applyTaskIn({ t, ctx: env.ctx, reg, nested }, 'r-000001.t2', 'deps_met', { expected_from: 'blocked' }));
    expect(go()).toEqual({ applied: false, reason: 'no_transition' });
    env.db.tables.tasks.get('r-000001.t1')!.state = 'merged';
    expect(go()).toMatchObject({ applied: true, to: 'ready' });
  });
  it('returns the post closures pushed by effects', async () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'building' });
    let ran = 0;
    const reg = makeReg({ orchestrator_commit: (ec) => { ec.post.push(async () => { ran++; }); } });
    const r = env.db.tx((t) => applyTaskIn({ t, ctx: env.ctx, reg, nested }, 'r-000001.t1', 'build_done', { expected_from: 'building' }));
    expect(r.applied && r.post.length).toBe(1);
    if (r.applied) await r.post[0]!();
    expect(ran).toBe(1);
  });
  it('a zero-row compare-and-set update throws CasFailure and rolls the transaction back', () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'checking' });
    const reg = makeReg({ record_check_results: (ec) => { ec.t.updateTask('r-000001.t1', 'checking', { state: 'cancelled' }); } });
    expect(() => env.db.tx((t) => applyTaskIn({ t, ctx: env.ctx, reg, nested }, 'r-000001.t1', 'checks_pass', { expected_from: 'checking' }))).toThrow(CasFailure);
    expect(env.db.tables.tasks.get('r-000001.t1')!.state).toBe('checking');
    expect(env.db.tables.events.length).toBe(0);
  });
});
