import { describe, it, expect } from 'vitest';
import type { NestedApply, EffectFn } from '../src/effect-types';
import type { EffectRegistry } from '../src/run-effects';
import { createTestEnv } from '../src/testing/test-env';
import { seedRun, seedTask, seedSession } from '../src/testing/seed';
import { applySessionIn } from '../src/apply-session-in';
import { CasFailure } from '../src/cas-failure';

const noop: EffectFn = () => undefined;
function makeReg(overrides: Record<string, EffectFn> = {}, order: string[] = []): EffectRegistry {
  return new Proxy({} as EffectRegistry, { get: (_t, k: string) => (ec) => { order.push(k + (ec.suffix ? ':' + ec.suffix : '')); (overrides[k] ?? noop)(ec); } });
}
const nested = {} as NestedApply;

describe('applySessionIn', () => {
  it('spawn_ok: starting to running, effect sees the session task and run, event has role and profile', () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'building' });
    seedSession(env.db, { state: 'starting', pid: null });
    let seen: unknown;
    const reg = makeReg({ record_pid: (ec) => { seen = [ec.machine, ec.session?.id, ec.task?.id, ec.run?.id, ec.params.pid]; ec.patch.pid = ec.params.pid ?? null; } });
    const r = env.db.tx((t) => applySessionIn({ t, ctx: env.ctx, reg, nested }, 's_00000001', 'spawn_ok', { expected_from: 'starting', params: { pid: 4242 } }));
    expect(r).toMatchObject({ applied: true, from: 'starting', to: 'running' });
    expect(seen).toEqual(['session', 's_00000001', 'r-000001.t1', 'r-000001', 4242]);
    expect(env.db.tables.sessions.get('s_00000001')).toMatchObject({ state: 'running', pid: 4242 });
    expect(env.db.tables.events[0]).toMatchObject({ kind: 'session.state_changed', run_id: 'r-000001', task_id: 'r-000001.t1', session_id: 's_00000001', payload: { from: 'starting', to: 'running', outcome: null, exit_reason: null, role: 'builder', profile_id: 'pf_000001' } });
  });
  it('a planner session has no task: effect sees task null', () => {
    const env = createTestEnv();
    seedRun(env.db, { state: 'planning' });
    seedSession(env.db, { role: 'planner', task_id: null, state: 'running' });
    let task: unknown = 'unset';
    const reg = makeReg({ classify_outcome: (ec) => { task = ec.task; } });
    env.db.tx((t) => applySessionIn({ t, ctx: env.ctx, reg, nested }, 's_00000001', 'process_exit', { expected_from: 'running' }));
    expect(task).toBeNull();
    expect(env.db.tables.sessions.get('s_00000001')!.state).toBe('ended');
  });
  it('the event payload reports the outcome and exit_reason set by effects', () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'building' });
    seedSession(env.db, { state: 'running' });
    const reg = makeReg({ set_outcome: (ec) => { ec.patch.outcome = 'crashed'; }, set_exit_reason: (ec) => { ec.patch.exit_reason = 'timeout'; } });
    env.db.tx((t) => applySessionIn({ t, ctx: env.ctx, reg, nested }, 's_00000001', 'timeout', { expected_from: 'running' }));
    expect(env.db.tables.events[0]!.payload).toMatchObject({ from: 'running', to: 'ended', outcome: 'crashed', exit_reason: 'timeout' });
  });
  it('settle moves ended to closed; unknown event, wrong state and missing session are refused', () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1 });
    seedSession(env.db, { state: 'ended', outcome: 'crashed', exit_reason: 'exited' });
    const reg = makeReg();
    const go = (id: string, ev: string, from: 'ended' | 'running') => env.db.tx((t) => applySessionIn({ t, ctx: env.ctx, reg, nested }, id as never, ev, { expected_from: from }));
    expect(go('s_00000001', 'spawn_ok', 'running')).toEqual({ applied: false, reason: 'cas' });
    expect(go('s_00000001', 'spawn_ok', 'ended')).toEqual({ applied: false, reason: 'no_transition' });
    expect(go('s_00000009', 'settle', 'ended')).toEqual({ applied: false, reason: 'missing' });
    expect(go('s_00000001', 'settle', 'ended')).toMatchObject({ applied: true, to: 'closed' });
    expect(env.db.tables.sessions.get('s_00000001')!.state).toBe('closed');
  });
  it('a zero-row update throws CasFailure', () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedSession(env.db, { state: 'running' });
    const reg = makeReg({ classify_outcome: (ec) => { ec.t.updateSession('s_00000001', 'running', { state: 'closed' }); } });
    expect(() => env.db.tx((t) => applySessionIn({ t, ctx: env.ctx, reg, nested }, 's_00000001', 'process_exit', { expected_from: 'running' }))).toThrow(CasFailure);
  });
});
