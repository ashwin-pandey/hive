import { describe, it, expect } from 'vitest';
import { createTestEnv } from '../../src/testing/test-env';
import { makeEffectCtx } from '../../src/testing/make-effect-ctx';
import { seedRun, seedTask, T0 } from '../../src/testing/seed';
import { clearWaitReason } from '../../src/effects/clear-wait-reason';
import { setWaitReason } from '../../src/effects/set-wait-reason';

describe('clearWaitReason', () => {
  it('clears wait_reason and wait_until and writes task.wait_changed when something was set', () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'ready', wait_reason: 'waiting_slot' });
    env.db.tx((t) => { const ec = makeEffectCtx(env, t); clearWaitReason(ec); expect(ec.patch).toEqual({ wait_reason: null, wait_until: null }); });
    expect(env.db.tables.events).toEqual([expect.objectContaining({ kind: 'task.wait_changed', run_id: 'r-000001', task_id: 'r-000001.t1', session_id: null, ts: T0, payload: { wait_reason: null, wait_until: null } })]);
  });
  it('still patches but writes no event when the wait was already empty', () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'ready' });
    env.db.tx((t) => { const ec = makeEffectCtx(env, t); clearWaitReason(ec); expect(ec.patch).toEqual({ wait_reason: null, wait_until: null }); });
    expect(env.db.tables.events.length).toBe(0);
  });
});

describe('setWaitReason', () => {
  it('sets the suffix as wait_reason with wait_until null and writes the event', () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'ready' });
    env.db.tx((t) => { const ec = makeEffectCtx(env, t, { suffix: 'merge_conflict' }); setWaitReason(ec); expect(ec.patch).toEqual({ wait_reason: 'merge_conflict', wait_until: null }); });
    expect(env.db.tables.events[0]).toMatchObject({ kind: 'task.wait_changed', task_id: 'r-000001.t1', payload: { wait_reason: 'merge_conflict', wait_until: null } });
  });
  it('limit takes wait_until from params.limit.resets_at', () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'building' });
    env.db.tx((t) => { const ec = makeEffectCtx(env, t, { suffix: 'limit', params: { limit: { resets_at: 1800003600000, account_id: 'a_000001' } } }); setWaitReason(ec); expect(ec.patch).toEqual({ wait_reason: 'limit', wait_until: 1800003600000 }); });
    expect(env.db.tables.events[0]!.payload).toEqual({ wait_reason: 'limit', wait_until: 1800003600000 });
  });
  it('limit without params.limit gives wait_until null', () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'qa' });
    env.db.tx((t) => { const ec = makeEffectCtx(env, t, { suffix: 'limit' }); setWaitReason(ec); expect(ec.patch.wait_until).toBeNull(); });
  });
});
