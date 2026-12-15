import { describe, it, expect } from 'vitest';
import { createTestEnv } from '../../src/testing/test-env';
import { seedRun, seedTask, seedSession } from '../../src/testing/seed';
import { cancelRun } from '../../src/controls/cancel-run';

const flush = async () => { for (let i = 0; i < 5; i++) await new Promise((r) => setImmediate(r)); };
describe('cancelRun (scenario 11b)', () => {
  it('returns after the transaction: tasks and sessions cancelled, finished_at set; the cleanup waits for the running merge job', async () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'building' }); seedTask(env.db, { n: 2, state: 'merging' }); seedTask(env.db, { n: 3, state: 'needs_you' });
    seedSession(env.db, { state: 'running' });
    const run = env.adapter.run({ sessionId: 's_00000001' } as never, () => undefined);
    env.state.live.set('s_00000001', { id: 's_00000001', run, adapter: env.adapter, taskId: 'r-000001.t1', runId: 'r-000001', role: 'builder', buffer: [], flushTimer: null, startedMono: 0 });
    let releaseMerge!: () => void;
    env.state.jobs.set('merge:r-000001', new Promise<void>((r) => { releaseMerge = r; }));
    expect(await cancelRun(env.ctx, 'r-000001')).toEqual({ ok: true });
    expect(env.db.tables.runs.get('r-000001')).toMatchObject({ state: 'cancelled', finished_at: 1800000000000 });
    expect([1, 2, 3].map((n) => env.db.tables.tasks.get(`r-000001.t${n}` as never)!.state)).toEqual(['cancelled', 'cancelled', 'cancelled']);
    expect(env.db.tables.sessions.get('s_00000001')).toMatchObject({ state: 'ended', exit_reason: 'killed_run_cancel' });
    expect(env.state.cancelling.has('r-000001')).toBe(true);
    await flush();
    expect(env.adapter.cancels).toEqual([{ reason: 'run_cancel', pid: 4000 }]);
    expect(env.git.callsOf('cleanupRun').length).toBe(0);
    releaseMerge();
    env.state.jobs.delete('merge:r-000001');
    await flush();
    expect(env.git.callsOf('cleanupRun')[0]!.args).toEqual(['r-000001']);
    expect(env.state.cancelling.has('r-000001')).toBe(false);
  });
  it('clears the needs_you reason of a cancelled task (the task row forbids a reason outside needs_you)', async () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'needs_you', needs_reason: 'permission_blocked' });
    expect(await cancelRun(env.ctx, 'r-000001')).toEqual({ ok: true });
    expect(env.db.tables.tasks.get('r-000001.t1' as never)).toMatchObject({ state: 'cancelled', needs_reason: null });
  });
  it('cancelling is set before the transaction and cleared when the run is already finished (conflict_state)', async () => {
    const env = createTestEnv();
    seedRun(env.db, { state: 'done' });
    expect(await cancelRun(env.ctx, 'r-000001')).toMatchObject({ ok: false, code: 'conflict_state' });
    expect(env.state.cancelling.has('r-000001')).toBe(false);
    expect(await cancelRun(env.ctx, 'r-000009')).toMatchObject({ ok: false, code: 'not_found' });
  });
  it('works from planning, awaiting_approval, paused and finishing; a failing cleanup is logged and cancelling is still cleared', async () => {
    for (const state of ['planning', 'awaiting_approval', 'paused', 'finishing'] as const) {
      const env = createTestEnv();
      seedRun(env.db, { state, pause_reason: state === 'paused' ? 'user' : null });
      expect(await cancelRun(env.ctx, 'r-000001')).toEqual({ ok: true });
      expect(env.db.tables.runs.get('r-000001')!.state).toBe('cancelled');
    }
    const env = createTestEnv();
    seedRun(env.db);
    env.git.failures.cleanupRun = new Error('busy');
    await cancelRun(env.ctx, 'r-000001');
    await flush();
    expect(env.log.find('job.error')[0]!.fields).toMatchObject({ job: 'cleanup:r-000001', error: 'busy' });
    expect(env.state.cancelling.has('r-000001')).toBe(false);
  });
});
