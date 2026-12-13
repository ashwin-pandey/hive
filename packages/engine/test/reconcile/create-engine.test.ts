import { describe, it, expect } from 'vitest';
import { createTestEnv } from '../../src/testing/test-env';
import { seedRun, seedTask, seedWorld } from '../../src/testing/seed';
import { createEngine } from '../../src/create-engine';

const opts = { pid: 111, serviceName: 'orch', version: '0.1.0' };
describe('createEngine', () => {
  it('start: reconcile (lock file written), then the tick loop is armed with a 0 ms timer', async () => {
    const env = createTestEnv();
    const engine = createEngine(env.deps, opts);
    await engine.start();
    expect(env.fs.files.get('/home/orch/service.lock')).toBe('111');
    expect(env.timers.delays).toEqual([0]);
    expect(env.log.find('engine.start').length).toBe(1);
  });
  it('start rejects when another live service holds the lock, and arms no tick', async () => {
    const env = createTestEnv({ alivePids: [222] });
    env.fs.files.set('/home/orch/service.lock', '222');
    env.exec.on((a) => a[0] === 'ps', { stdout: 'node /opt/orch/service.js\n' });
    const engine = createEngine(env.deps, opts);
    await expect(engine.start()).rejects.toThrow('already running with pid 222');
    expect(env.timers.count()).toBe(0);
  });
  it('stop runs the graceful shutdown: lock released, no more ticks', async () => {
    const env = createTestEnv();
    const engine = createEngine(env.deps, opts);
    await engine.start();
    await engine.stop();
    expect(env.fs.files.has('/home/orch/service.lock')).toBe(false);
    expect(env.log.find('engine.stop').length).toBe(1);
    engine.kick();
    expect(env.timers.delays).toEqual([0]);
  });
  it('kick schedules one immediate tick, a second kick is ignored', () => {
    const env = createTestEnv();
    const engine = createEngine(env.deps, opts);
    engine.kick(); engine.kick();
    expect(env.timers.delays).toEqual([0]);
  });
  it('control methods delegate to the controls (pause, resume, cancel, retry, not found)', async () => {
    const env = createTestEnv();
    seedWorld(env.db); seedRun(env.db); seedTask(env.db, { n: 1, state: 'needs_you', needs_reason: 'blocked' });
    const engine = createEngine(env.deps, opts);
    expect(await engine.pauseRun('r-000001')).toEqual({ ok: true });
    expect(env.db.tables.runs.get('r-000001')!.state).toBe('paused');
    expect(await engine.resumeRun('r-000001')).toEqual({ ok: true });
    expect(await engine.retryTask('r-000001.t1', 'again')).toEqual({ ok: true });
    expect(env.db.tables.tasks.get('r-000001.t1')!.state).toBe('ready');
    expect(await engine.skipTask('r-000001.t1')).toEqual({ ok: true });
    expect(await engine.cancelTask('r-000001.t1')).toMatchObject({ ok: false, code: 'conflict_state' });
    expect(await engine.cancelRun('r-000001')).toEqual({ ok: true });
    expect(await engine.approvePlan('r-000009', 'r-000009.v1')).toMatchObject({ ok: false, code: 'not_found' });
    expect(await engine.rejectPlan('r-000009', null)).toMatchObject({ ok: false, code: 'not_found' });
    expect(await engine.openPullRequest('r-000009')).toMatchObject({ ok: false, code: 'not_found' });
  });
  it('read methods: githubStatus, listMemoryNotes, readSessionLogTail', async () => {
    const env = createTestEnv();
    const engine = createEngine(env.deps, opts);
    await env.memory.appendNotes('r-000001', 's_00000001', ['one']);
    expect(await engine.githubStatus()).toEqual({ ok: true, message: 'ok' });
    expect((await engine.listMemoryNotes('r-000001')).map((n) => n.text)).toEqual(['one']);
    expect(await engine.readSessionLogTail('s_00000001', 10)).toBe('');
  });
});
