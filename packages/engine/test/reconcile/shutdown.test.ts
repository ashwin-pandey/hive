import { describe, it, expect } from 'vitest';
import { createTestEnv } from '../../src/testing/test-env';
import { seedRun, seedTask, seedSession } from '../../src/testing/seed';
import { shutdown } from '../../src/shutdown';

function withLive(env: ReturnType<typeof createTestEnv>, lines: number) {
  const run = env.adapter.run({ sessionId: 's_00000001' } as never, () => undefined);
  const buffer = Array.from({ length: lines }, (_v, i) => ({ ts: 1800000000000 + i, event: { type: 'text' as const, text: `t${i}` } }));
  env.state.live.set('s_00000001', { id: 's_00000001', run, adapter: env.adapter, taskId: 'r-000001.t1', runId: 'r-000001', role: 'builder', buffer, flushTimer: null, startedMono: 0 });
}
describe('shutdown (engine-spec section 18)', () => {
  it('stops scheduling, cancels live sessions with reason shutdown, keeps rows and tasks as they are, flushes buffers, releases the lock, logs engine.stop', async () => {
    const env = createTestEnv();
    seedRun(env.db); seedTask(env.db, { n: 1, state: 'building' }); seedSession(env.db, { state: 'running' });
    env.fs.files.set('/home/orch/service.lock', '111');
    withLive(env, 2);
    await shutdown(env.ctx, 'SIGTERM');
    expect(env.state.shuttingDown).toBe(true);
    expect(env.adapter.cancels).toEqual([{ reason: 'shutdown', pid: 4000 }]);
    expect(env.db.tables.sessions.get('s_00000001')!.state).toBe('running');
    expect(env.db.tables.tasks.get('r-000001.t1')!.state).toBe('building');
    expect(env.fs.files.get('/home/orch/logs/r-000001/s_00000001.jsonl')!.trim().split('\n').length).toBe(2);
    expect(env.state.live.get('s_00000001')!.buffer).toEqual([]);
    expect(env.fs.files.has('/home/orch/service.lock')).toBe(false);
    expect(env.log.find('engine.stop')[0]!.fields).toEqual({ reason: 'SIGTERM', live_sessions: 1 });
    expect(env.git.calls.length).toBe(0);
  });
  it('does not wait longer than 20 s for a job that never ends, and never aborts it', async () => {
    const env = createTestEnv();
    env.state.jobs.set('merge:r-000001', new Promise(() => undefined));
    await shutdown(env.ctx, 'SIGINT');
    expect(env.proc.sleeps).toContain(20000);
    expect(env.state.jobs.size).toBe(1);
    expect(env.log.find('engine.stop')[0]!.fields).toEqual({ reason: 'SIGINT', live_sessions: 0 });
  });
  it('with nothing running it still releases the lock and logs', async () => {
    const env = createTestEnv();
    env.fs.files.set('/home/orch/service.lock', '111');
    await shutdown(env.ctx, 'stop');
    expect(env.fs.files.has('/home/orch/service.lock')).toBe(false);
    expect(env.state.shuttingDown).toBe(true);
  });
  it('a second call is harmless', async () => {
    const env = createTestEnv();
    await shutdown(env.ctx, 'a');
    await shutdown(env.ctx, 'b');
    expect(env.log.find('engine.stop').length).toBe(2);
  });
});
