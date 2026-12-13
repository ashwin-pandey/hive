import { describe, it, expect } from 'vitest';
import { createTestEnv } from '../src/testing/test-env';
import { seedRun, seedTask, seedSession, T0 } from '../src/testing/seed';
import { applyRunEvent } from '../src/apply-run-event';

describe('applyRunEvent (real effects)', () => {
  it('scenario 10: resume from a budget pause adds 10 to the budget and clears the reason', () => {
    const env = createTestEnv();
    seedRun(env.db, { state: 'paused', pause_reason: 'budget', session_budget: 2 });
    const r = applyRunEvent(env.ctx, 'r-000001', 'resume', { expected_from: 'paused' });
    expect(r).toMatchObject({ applied: true, from: 'paused', to: 'running' });
    expect(env.db.tables.runs.get('r-000001')).toMatchObject({ state: 'running', session_budget: 12, pause_reason: null });
    expect(env.log.find('run.transition')[0]!.fields).toEqual({ run: 'r-000001', from: 'paused', to: 'running', event: 'resume', pause_reason: null });
  });
  it('resume from final_check_failed goes back to finishing', () => {
    const env = createTestEnv();
    seedRun(env.db, { state: 'paused', pause_reason: 'final_check_failed' });
    applyRunEvent(env.ctx, 'r-000001', 'resume', { expected_from: 'paused' });
    expect(env.db.tables.runs.get('r-000001')).toMatchObject({ state: 'finishing', pause_reason: null });
  });
  it('scenario 11b: cancel cancels every open task, kills the live session and sets finished_at', async () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'building' });
    seedTask(env.db, { n: 2, state: 'merging' });
    seedTask(env.db, { n: 3, state: 'needs_you' });
    seedTask(env.db, { n: 4, state: 'merged' });
    seedSession(env.db, { state: 'running' });
    const r = applyRunEvent(env.ctx, 'r-000001', 'cancel', { expected_from: 'running' });
    expect(r).toMatchObject({ applied: true, to: 'cancelled' });
    const st = (n: number) => env.db.tables.tasks.get(`r-000001.t${n}` as never)!.state;
    expect([st(1), st(2), st(3), st(4)]).toEqual(['cancelled', 'cancelled', 'cancelled', 'merged']);
    expect(env.db.tables.sessions.get('s_00000001')).toMatchObject({ state: 'ended', outcome: 'crashed', exit_reason: 'killed_run_cancel' });
    expect(env.db.tables.runs.get('r-000001')!.finished_at).toBe(T0);
    if (r.applied) for (const p of r.post) await p();
    expect(env.git.callsOf('removeWorktree').length).toBe(3);
  });
  it('final_check_fail with rounds left creates a fix task and raises the budget', () => {
    const env = createTestEnv();
    seedRun(env.db, { state: 'finishing', session_budget: 16 });
    seedTask(env.db, { n: 1, state: 'merged' });
    applyRunEvent(env.ctx, 'r-000001', 'final_check_fail', { expected_from: 'finishing', params: { fix_failure_text: 'FAIL' } });
    expect(env.db.tables.runs.get('r-000001')).toMatchObject({ state: 'running', fix_rounds: 1, session_budget: 19 });
    expect(env.db.tables.tasks.get('r-000001.t2')).toMatchObject({ phase: 'fix', state: 'ready' });
  });
  it('refusals: cas, no_transition, missing', () => {
    const env = createTestEnv();
    seedRun(env.db);
    expect(applyRunEvent(env.ctx, 'r-000001', 'resume', { expected_from: 'paused' })).toEqual({ applied: false, reason: 'cas' });
    expect(applyRunEvent(env.ctx, 'r-000001', 'resume', { expected_from: 'running' })).toEqual({ applied: false, reason: 'no_transition' });
    expect(applyRunEvent(env.ctx, 'r-000009', 'pause', { expected_from: 'running' })).toEqual({ applied: false, reason: 'missing' });
    expect(env.db.tables.events.length).toBe(0);
  });
});
