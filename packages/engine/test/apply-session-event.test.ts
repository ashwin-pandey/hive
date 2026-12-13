import { describe, it, expect } from 'vitest';
import { createTestEnv } from '../src/testing/test-env';
import { seedRun, seedTask, seedSession, T0 } from '../src/testing/seed';
import { makeFinish, makeSummary } from '../src/testing/fake-finish';
import { applySessionEvent } from '../src/apply-session-event';

describe('applySessionEvent (real effects)', () => {
  it('spawn_ok stores the pid and logs session.running', () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'building' });
    seedSession(env.db, { state: 'starting', pid: null });
    const r = applySessionEvent(env.ctx, 's_00000001', 'spawn_ok', { expected_from: 'starting', params: { pid: 4242 } });
    expect(r).toMatchObject({ applied: true, to: 'running' });
    expect(env.db.tables.sessions.get('s_00000001')).toMatchObject({ state: 'running', pid: 4242 });
    expect(env.log.find('session.running')[0]!.fields).toEqual({ session: 's_00000001', pid: 4242 });
  });
  it('process_exit applies the classification and token summary, logs session.end', () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'building' });
    seedSession(env.db, { state: 'running' });
    const finish = makeFinish({ duration_ms: 5000, summary: makeSummary({ model: 'haiku', tokens: { tokens_in: 12, tokens_out: 6, input_tokens: 10, cache_creation_tokens: 0, cache_read_tokens: 2, cost_usd: 0.5 } }) });
    const classification = { outcome: 'done' as const, exit_reason: 'exited' as const, result_status: 'done' as const, verdict: null, limit: null, rule: 'R7' };
    const r = applySessionEvent(env.ctx, 's_00000001', 'process_exit', { expected_from: 'running', params: { classification, finish, exit_code: 0 } });
    expect(r).toMatchObject({ applied: true, to: 'ended' });
    expect(env.db.tables.sessions.get('s_00000001')).toMatchObject({ state: 'ended', outcome: 'done', exit_reason: 'exited', result_status: 'done', tokens_in: 12, tokens_out: 6, model_used: 'haiku', ended_at: T0, pid: null });
    expect(env.log.find('session.end')[0]!.fields).toEqual({ session: 's_00000001', outcome: 'done', exit_reason: 'exited', rule: 'R7', exit_code: 0, dur_ms: 5000, tokens_in: 12, tokens_out: 6, cost_usd: 0.5 });
  });
  it('spawn_fail ends a starting session as crashed with exit_reason spawn_failed', () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'building' });
    seedSession(env.db, { state: 'starting', pid: null });
    applySessionEvent(env.ctx, 's_00000001', 'spawn_fail', { expected_from: 'starting' });
    expect(env.db.tables.sessions.get('s_00000001')).toMatchObject({ state: 'ended', outcome: 'crashed', exit_reason: 'spawn_failed' });
  });
  it('settle closes an ended session; refusals do not log', () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedSession(env.db, { state: 'ended', outcome: 'crashed', exit_reason: 'exited' });
    expect(applySessionEvent(env.ctx, 's_00000001', 'spawn_ok', { expected_from: 'running' })).toEqual({ applied: false, reason: 'cas' });
    expect(applySessionEvent(env.ctx, 's_00000009', 'settle', { expected_from: 'ended' })).toEqual({ applied: false, reason: 'missing' });
    expect(env.log.find('session.running').length).toBe(0);
    expect(applySessionEvent(env.ctx, 's_00000001', 'settle', { expected_from: 'ended' })).toMatchObject({ applied: true, to: 'closed' });
    expect(env.db.tables.sessions.get('s_00000001')!.state).toBe('closed');
  });
});
