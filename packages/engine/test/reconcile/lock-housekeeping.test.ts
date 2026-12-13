import { describe, it, expect } from 'vitest';
import { createTestEnv } from '../../src/testing/test-env';
import { seedRun } from '../../src/testing/seed';
import { acquireLock } from '../../src/acquire-lock';
import { releaseLock } from '../../src/release-lock';
import { housekeeping } from '../../src/housekeeping';

const LOCK = '/home/orch/service.lock';
describe('acquireLock', () => {
  it('creates the lock file with our pid when none exists', async () => {
    const env = createTestEnv();
    expect(await acquireLock(env.ctx, 111, 'orch')).toEqual({ ok: true });
    expect(env.fs.files.get(LOCK)).toBe('111');
  });
  it('refuses when the lock names a live process whose command line contains the service name', async () => {
    const env = createTestEnv({ alivePids: [222] });
    env.fs.files.set(LOCK, '222\n');
    env.exec.on((a) => a[0] === 'ps', { stdout: 'node /opt/orch/service.js --port 8787\n' });
    const r = await acquireLock(env.ctx, 111, 'orch');
    expect(r).toEqual({ ok: false, message: 'orchestrator already running with pid 222 (lock file /home/orch/service.lock)' });
    expect(env.fs.files.get(LOCK)).toBe('222\n');
  });
  it('replaces a stale lock: dead pid, or a live pid that is another program, or garbage', async () => {
    const a = createTestEnv();
    a.fs.files.set(LOCK, '222');
    expect(await acquireLock(a.ctx, 111, 'orch')).toEqual({ ok: true });
    expect(a.fs.files.get(LOCK)).toBe('111');
    const b = createTestEnv({ alivePids: [222] });
    b.fs.files.set(LOCK, '222');
    b.exec.on((a2) => a2[0] === 'ps', { stdout: 'vim notes.txt\n' });
    expect(await acquireLock(b.ctx, 111, 'orch')).toEqual({ ok: true });
    expect(b.fs.files.get(LOCK)).toBe('111');
    const c = createTestEnv();
    c.fs.files.set(LOCK, 'not a pid');
    expect(await acquireLock(c.ctx, 111, 'orch')).toEqual({ ok: true });
    expect(c.fs.files.get(LOCK)).toBe('111');
  });
});
describe('releaseLock', () => {
  it('removes the lock file and tolerates a missing one', async () => {
    const env = createTestEnv();
    env.fs.files.set(LOCK, '111');
    await releaseLock(env.ctx);
    expect(env.fs.files.has(LOCK)).toBe(false);
    await releaseLock(env.ctx);
  });
});
describe('housekeeping', () => {
  it('deletes idempotency rows older than idempotency_hours (24 h)', async () => {
    const env = createTestEnv();
    const rec = (key: string, created_at: number) => ({ key, request_hash: 'h', run_id: null, response_status: 201, response_body: '{}', created_at });
    env.db.tables.idempotency.set('old', rec('old', 1800000000000 - 24 * 3600000 - 1));
    env.db.tables.idempotency.set('edge', rec('edge', 1800000000000 - 24 * 3600000));
    env.db.tables.idempotency.set('new', rec('new', 1800000000000 - 1000));
    await housekeeping(env.ctx);
    expect([...env.db.tables.idempotency.keys()]).toEqual(['edge', 'new']);
  });
  it('deletes session log files older than log_days (30 d) of every run, keeps newer ones', async () => {
    const env = createTestEnv();
    seedRun(env.db); seedRun(env.db, { id: 'r-000002', state: 'done' });
    const day = 86400000; const now = 1800000000000;
    const put = (path: string, age: number) => { env.fs.files.set(path, 'x'); env.fs.mtimes.set(path, now - age); };
    put('/home/orch/logs/r-000001/s_a.jsonl', 31 * day);
    put('/home/orch/logs/r-000001/s_b.jsonl', 29 * day);
    put('/home/orch/logs/r-000002/s_c.raw.jsonl', 40 * day);
    await housekeeping(env.ctx);
    expect([...env.fs.files.keys()].sort()).toEqual(['/home/orch/logs/r-000001/s_b.jsonl']);
  });
  it('does nothing harmful with no runs and no directories', async () => {
    const env = createTestEnv();
    await expect(housekeeping(env.ctx)).resolves.toBeUndefined();
  });
});
