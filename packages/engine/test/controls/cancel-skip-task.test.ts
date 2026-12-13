import { describe, it, expect } from 'vitest';
import { createTestEnv } from '../../src/testing/test-env';
import { seedRun, seedTask, seedSession, seedDep } from '../../src/testing/seed';
import { cancelTask } from '../../src/controls/cancel-task';
import { skipTask } from '../../src/controls/skip-task';

function withLive(env: ReturnType<typeof createTestEnv>) {
  const run = env.adapter.run({ sessionId: 's_00000001' } as never, () => undefined);
  env.state.live.set('s_00000001', { id: 's_00000001', run, adapter: env.adapter, taskId: 'r-000001.t1', runId: 'r-000001', role: 'builder', buffer: [], flushTimer: null, startedMono: 0 });
}
describe('cancelTask (scenario 11a)', () => {
  it('building task with a live session: session killed_cancel, task cancelled, process cancelled with reason cancel, worktree removed, dependent stays blocked', async () => {
    const env = createTestEnv();
    seedRun(env.db); seedTask(env.db, { n: 1, state: 'building' }); seedTask(env.db, { n: 2, state: 'blocked' }); seedDep(env.db, 2, 1);
    seedSession(env.db, { state: 'running' }); withLive(env);
    expect(await cancelTask(env.ctx, 'r-000001.t1')).toEqual({ ok: true });
    expect(env.db.tables.tasks.get('r-000001.t1')!.state).toBe('cancelled');
    expect(env.db.tables.sessions.get('s_00000001')).toMatchObject({ state: 'ended', outcome: 'crashed', exit_reason: 'killed_cancel' });
    expect(env.adapter.cancels).toEqual([{ reason: 'cancel', pid: 4000 }]);
    expect(env.git.callsOf('removeWorktree')[0]!.args).toEqual(['r-000001.t1']);
    expect(env.db.tables.tasks.get('r-000001.t2')!.state).toBe('blocked');
  });
  it.each(['blocked', 'ready', 'checking', 'qa', 'needs_you'] as const)('a %s task can be cancelled', async (state) => {
    const env = createTestEnv();
    seedRun(env.db); seedTask(env.db, { n: 1, state });
    expect(await cancelTask(env.ctx, 'r-000001.t1')).toEqual({ ok: true });
    expect(env.db.tables.tasks.get('r-000001.t1')!.state).toBe('cancelled');
  });
  it('merging, merged, skipped and cancelled tasks give conflict_state; unknown task gives not_found', async () => {
    const env = createTestEnv();
    seedRun(env.db);
    for (const [n, state] of [[1, 'merging'], [2, 'merged'], [3, 'skipped'], [4, 'cancelled']] as const) seedTask(env.db, { n, state });
    for (const n of [1, 2, 3, 4]) expect(await cancelTask(env.ctx, `r-000001.t${n}` as never)).toMatchObject({ ok: false, code: 'conflict_state' });
    expect(env.db.tables.tasks.get('r-000001.t1')!.state).toBe('merging');
    expect(await cancelTask(env.ctx, 'r-000001.t9' as never)).toMatchObject({ ok: false, code: 'not_found' });
  });
});
describe('skipTask', () => {
  it('skips with kill_skip and reason skip; the next tick promotes dependents (kick requested)', async () => {
    const env = createTestEnv();
    seedRun(env.db); seedTask(env.db, { n: 1, state: 'building' });
    seedSession(env.db, { state: 'running' }); withLive(env);
    expect(await skipTask(env.ctx, 'r-000001.t1')).toEqual({ ok: true });
    expect(env.db.tables.tasks.get('r-000001.t1')!.state).toBe('skipped');
    expect(env.db.tables.sessions.get('s_00000001')!.exit_reason).toBe('killed_skip');
    expect(env.adapter.cancels[0]!.reason).toBe('skip');
    expect(env.kicks.count).toBeGreaterThan(0);
  });
  it('merging gives conflict_state', async () => {
    const env = createTestEnv();
    seedRun(env.db); seedTask(env.db, { n: 1, state: 'merging' });
    expect(await skipTask(env.ctx, 'r-000001.t1')).toMatchObject({ ok: false, code: 'conflict_state' });
  });
});
