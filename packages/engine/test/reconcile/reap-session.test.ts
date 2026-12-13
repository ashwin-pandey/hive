import { describe, it, expect } from 'vitest';
import { createTestEnv } from '../../src/testing/test-env';
import { seedRun, seedTask, seedSession, seedWorld } from '../../src/testing/seed';
import { isAliveAndOurs, reapSession } from '../../src/reap-session';

const OURS = { stdout: '/usr/local/bin/claude -p --output-format stream-json --verbose\n' };
function setup(pid: number | null, alive: number[], ps: object = OURS, sessOver: object = {}) {
  const env = createTestEnv({ alivePids: alive });
  seedWorld(env.db); seedRun(env.db); seedTask(env.db, { n: 1, state: 'building' });
  seedSession(env.db, { state: 'running', pid, ...sessOver });
  env.exec.on((a) => a[0] === 'ps', ps);
  return env;
}
describe('isAliveAndOurs', () => {
  it('true only when the pid exists and its command line has stream-json and the claude binary name', async () => {
    const env = setup(4242, [4242]);
    expect(await isAliveAndOurs(env.ctx, 4242)).toBe(true);
    expect(env.exec.calls[0]!.argv).toEqual(['ps', '-o', 'command=', '-p', '4242']);
  });
  it('false for a dead pid (ps is not even asked), for a foreign command, and for a missing stream-json flag', async () => {
    const a = setup(4242, []);
    expect(await isAliveAndOurs(a.ctx, 4242)).toBe(false);
    expect(a.exec.calls.length).toBe(0);
    const b = setup(4242, [4242], { stdout: 'vim notes.txt\n' });
    expect(await isAliveAndOurs(b.ctx, 4242)).toBe(false);
    const c = setup(4242, [4242], { stdout: '/usr/local/bin/claude -p hello\n' });
    expect(await isAliveAndOurs(c.ctx, 4242)).toBe(false);
    const d = setup(4242, [4242], { exitCode: 1, stdout: '' });
    expect(await isAliveAndOurs(d.ctx, 4242)).toBe(false);
  });
});
describe('reapSession', () => {
  it('scenario 9 (R1): an alive orphan gets SIGTERM to its group; the session is reaped and settled; the task is rebuilt for free', async () => {
    const env = setup(4242, [4242]);
    await reapSession(env.ctx, env.db.tables.sessions.get('s_00000001')!);
    expect(env.proc.kills).toEqual([{ pid: -4242, signal: 'SIGTERM' }]);
    expect(env.db.tables.sessions.get('s_00000001')).toMatchObject({ state: 'closed', outcome: 'crashed', exit_reason: 'reaped' });
    expect(env.db.tables.tasks.get('r-000001.t1')).toMatchObject({ state: 'ready', infra_attempt: 0, attempt: 0, last_failure: 'Session was interrupted by a service restart.' });
  });
  it('a process that ignores SIGTERM is waited for up to 10 s (in 250 ms steps) and then killed with SIGKILL', async () => {
    const env = setup(4242, [4242]);
    env.proc.stubborn.add(4242);
    await reapSession(env.ctx, env.db.tables.sessions.get('s_00000001')!);
    expect(env.proc.kills.map((k) => k.signal)).toEqual(['SIGTERM', 'SIGKILL']);
    expect(env.proc.sleeps.length).toBe(40);
    expect(env.proc.sleeps.every((s) => s === 250)).toBe(true);
    expect(env.db.tables.sessions.get('s_00000001')!.exit_reason).toBe('reaped');
  });
  it('R2: a dead or missing pid is not signalled; the session is still reaped', async () => {
    const a = setup(4242, []);
    await reapSession(a.ctx, a.db.tables.sessions.get('s_00000001')!);
    expect(a.proc.kills).toEqual([]);
    expect(a.db.tables.sessions.get('s_00000001')!.exit_reason).toBe('reaped');
    const b = setup(null, [], OURS, { state: 'starting' });
    await reapSession(b.ctx, b.db.tables.sessions.get('s_00000001')!);
    expect(b.db.tables.sessions.get('s_00000001')).toMatchObject({ state: 'closed', exit_reason: 'reaped' });
    expect(b.db.tables.tasks.get('r-000001.t1')!.state).toBe('ready');
  });
  it('a foreign process with a reused pid is never signalled', async () => {
    const env = setup(4242, [4242], { stdout: 'postgres: writer\n' });
    await reapSession(env.ctx, env.db.tables.sessions.get('s_00000001')!);
    expect(env.proc.kills).toEqual([]);
    expect(env.db.tables.sessions.get('s_00000001')!.exit_reason).toBe('reaped');
  });
});
