import { describe, it, expect } from 'vitest';
import { createTestEnv } from '../../src/testing/test-env';
import { makeEffectCtx } from '../../src/testing/make-effect-ctx';
import { seedRun, seedTask, T0 } from '../../src/testing/seed';
import { insertSessionOfRole, insertSessionRow } from '../../src/effects/insert-session-row';
import { settleSession } from '../../src/effects/settle-session';

describe('insertSessionOfRole', () => {
  it('inserts a starting session with a generated id, log path and a session.state_changed event', () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'qa', attempt: 1 });
    const s = env.db.tx((t) => insertSessionOfRole(t, env.ctx, { run_id: 'r-000001', task_id: 'r-000001.t1', profile_id: 'pf_000002', role: 'qa', attempt: 1, now: T0 }));
    expect(s.id).toBe('s_01234567');
    expect(env.db.tables.sessions.get('s_01234567')).toEqual({ id: 's_01234567', run_id: 'r-000001', task_id: 'r-000001.t1', profile_id: 'pf_000002', role: 'qa', state: 'starting', outcome: null, exit_reason: null, result_status: null, verdict: null, attempt: 1, pid: null, provider_session_id: null, model_used: null, log_path: '/home/orch/logs/r-000001/s_01234567.jsonl', started_at: T0, ended_at: null, tokens_in: 0, tokens_out: 0 });
    expect(env.db.tables.events).toEqual([expect.objectContaining({ kind: 'session.state_changed', run_id: 'r-000001', task_id: 'r-000001.t1', session_id: 's_01234567', ts: T0, payload: { from: null, to: 'starting', outcome: null, exit_reason: null, role: 'qa', profile_id: 'pf_000002' } })]);
  });
  it('a planner session has task_id null; the next id continues the fake rng', () => {
    const env = createTestEnv();
    seedRun(env.db, { state: 'planning' });
    const ids = env.db.tx((t) => [
      insertSessionOfRole(t, env.ctx, { run_id: 'r-000001', task_id: null, profile_id: 'pf_000003', role: 'planner', attempt: 0, now: T0 }).id,
      insertSessionOfRole(t, env.ctx, { run_id: 'r-000001', task_id: null, profile_id: 'pf_000003', role: 'planner', attempt: 0, now: T0 }).id,
    ]);
    expect(ids).toEqual(['s_01234567', 's_89abcdef']);
    expect(env.db.tables.sessions.get('s_01234567')!.task_id).toBeNull();
  });
});
describe('insertSessionRow (effect insert_session_builder)', () => {
  it('inserts a builder session for the task with attempt, using params.profile_id', () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'ready', attempt: 2 });
    env.db.tx((t) => { insertSessionRow(makeEffectCtx(env, t, { params: { profile_id: 'pf_000001' } })); });
    expect(env.db.tables.sessions.get('s_01234567')).toMatchObject({ role: 'builder', state: 'starting', attempt: 2, profile_id: 'pf_000001', task_id: 'r-000001.t1' });
  });
  it('throws when params.profile_id is missing', () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1 });
    env.db.tx((t) => { expect(() => insertSessionRow(makeEffectCtx(env, t))).toThrow('profile_id missing'); });
  });
});
describe('settleSession', () => {
  it('fires session settle (expected ended) for params.session_id and adopts its post closures', () => {
    const env = createTestEnv();
    env.db.tx((t) => {
      const ec = makeEffectCtx(env, t, { params: { session_id: 's_00000001' } });
      const fn = async () => undefined;
      const rec = ec.apply;
      ec.apply = { ...rec, session: (id, ev, o) => { rec.session(id, ev, o); return { applied: true, from: 'ended', to: 'closed', post: [fn] }; } };
      settleSession(ec);
      expect(ec.post).toEqual([fn]);
    });
    expect(env.nested).toEqual([{ kind: 'session', id: 's_00000001', event: 'settle', expected_from: 'ended', params: undefined, later: false }]);
  });
  it('does nothing without params.session_id', () => {
    const env = createTestEnv();
    env.db.tx((t) => { settleSession(makeEffectCtx(env, t)); });
    expect(env.nested).toEqual([]);
  });
});
