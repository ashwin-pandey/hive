import { describe, it, expect } from 'vitest';
import { createTestEnv } from '../../src/testing/test-env';
import { seedRun, seedTask, seedSession, seedWorld } from '../../src/testing/seed';
import { reconcile } from '../../src/reconcile';

const opts = { pid: 111, serviceName: 'orch', version: '0.1.0' };
describe('reconcile (engine-spec section 16)', () => {
  it('step 0 failure: the lock is held by a live service, nothing else happens', async () => {
    const env = createTestEnv({ alivePids: [222] });
    env.fs.files.set('/home/orch/service.lock', '222');
    env.exec.on((a) => a[0] === 'ps', { stdout: 'node /opt/orch/service.js\n' });
    seedRun(env.db); seedTask(env.db, { n: 1, state: 'building' }); seedSession(env.db, { state: 'running', pid: null });
    const r = await reconcile(env.ctx, opts);
    expect(r).toMatchObject({ ok: false });
    expect(env.db.tables.sessions.get('s_00000001')!.state).toBe('running');
    expect(env.log.find('engine.start')).toEqual([]);
  });
  it('scenario 12: reaps open sessions, processes ended ones, fixes orphans, cleans leftovers, logs engine.start', async () => {
    const env = createTestEnv();
    seedWorld(env.db); seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'building' });
    seedTask(env.db, { n: 2, state: 'building' });
    seedTask(env.db, { n: 3, state: 'building' });
    seedTask(env.db, { n: 4, state: 'merged' });
    seedTask(env.db, { n: 5, state: 'checking' });
    seedSession(env.db, { task_id: 'r-000001.t1', state: 'running', pid: 5555 });
    seedSession(env.db, { task_id: 'r-000001.t2', state: 'ended', outcome: 'incomplete', exit_reason: 'exited', result_status: null });
    env.fs.files.set(`${env.deps.paths.taskWorktree('r-000001.t4')}/x`, 'x');
    env.state.lastTickMs = 1;
    const r = await reconcile(env.ctx, opts);
    expect(r).toEqual({ ok: true });
    expect(env.fs.files.get('/home/orch/service.lock')).toBe('111');
    expect(env.db.tables.tasks.get('r-000001.t1')).toMatchObject({ state: 'ready', infra_attempt: 0 });
    expect(env.db.tables.tasks.get('r-000001.t2')!.state).toBe('ready');
    expect(env.db.tables.tasks.get('r-000001.t3')).toMatchObject({ state: 'ready', last_failure: 'Orphaned task state at startup.' });
    expect(env.db.tables.tasks.get('r-000001.t5')!.state).toBe('checking');
    expect(env.git.callsOf('deleteTaskBranch')[0]!.args).toEqual(['r-000001.t4']);
    expect([...env.db.tables.sessions.values()].every((s) => s.state === 'closed')).toBe(true);
    expect(env.state.lastTickMs).toBeNull();
    expect(env.log.find('engine.start')[0]!.fields).toEqual({ home: '/home/orch', tick_ms: 1000, version: '0.1.0' });
  });
  it('is safe on an empty database', async () => {
    const env = createTestEnv();
    expect(await reconcile(env.ctx, opts)).toEqual({ ok: true });
    expect(env.log.find('engine.start').length).toBe(1);
  });
});
