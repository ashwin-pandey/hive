import { describe, it, expect } from 'vitest';
import { createTestEnv } from '../../src/testing/test-env';
import { makeHandle } from '../../src/testing/make-handle';
import { seedRun, seedTask, seedSession, seedWorld } from '../../src/testing/seed';
import { prepareSessionDir } from '../../src/prepare-session-dir';

const W = '/work/wt';
describe('prepareSessionDir', () => {
  it('removes stale out files, creates out and in, writes task.json, memory.md and previous-failure.md', async () => {
    const env = createTestEnv();
    seedWorld(env.db); seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'building', attempt: 1, title: 'Core', phase: 'api', description: 'Do it', last_failure: 'tests failed', base_sha: 'e'.repeat(40) });
    seedSession(env.db, { state: 'starting' });
    env.fs.files.set(`${W}/.orch/out/result.json`, 'STALE');
    env.fs.files.set(`${W}/.orch/out/verdict.json`, 'STALE');
    await env.memory.appendNotes('r-000001', 's_00000009', ['use pnpm']);
    await prepareSessionDir(env.ctx, makeHandle(env, 's_00000001'), W);
    expect(env.fs.files.has(`${W}/.orch/out/result.json`)).toBe(false);
    expect(env.fs.files.has(`${W}/.orch/out/verdict.json`)).toBe(false);
    expect(await env.fs.exists(`${W}/.orch/out`)).toBe(true);
    expect(await env.fs.exists(`${W}/.orch/in`)).toBe(true);
    expect(JSON.parse(env.fs.files.get(`${W}/.orch/in/task.json`)!)).toEqual({ id: 'r-000001.t1', n: 1, title: 'Core', phase: 'api', description: 'Do it', contract: { scope: { allow: ['src/**'], deny: [] }, protected: [], creates: [], allow_empty: false, checks: [{ id: 'test', label: 'Unit tests', argv: ['pnpm', 'test'], expect: { exit: 0 }, timeout_s: 300 }] }, attempt: 1, run_branch: 'orch/r-000001/run', task_branch: 'orch/r-000001/t1', base_sha: 'e'.repeat(40) });
    expect(env.fs.files.get(`${W}/.orch/in/memory.md`)).toBe('- [s_00000009] use pnpm');
    expect(env.fs.files.get(`${W}/.orch/in/previous-failure.md`)).toBe('tests failed');
  });
  it('writes no previous-failure.md when the task has no last_failure', async () => {
    const env = createTestEnv();
    seedWorld(env.db); seedRun(env.db); seedTask(env.db, { n: 1, state: 'building' }); seedSession(env.db, { state: 'starting' });
    await prepareSessionDir(env.ctx, makeHandle(env, 's_00000001'), W);
    expect(env.fs.files.has(`${W}/.orch/in/previous-failure.md`)).toBe(false);
    expect(env.fs.files.get(`${W}/.orch/in/memory.md`)).toBe('(none)');
  });
  it('a planner session only gets the out and in directories', async () => {
    const env = createTestEnv();
    seedWorld(env.db); seedRun(env.db, { state: 'planning' }); seedSession(env.db, { role: 'planner', task_id: null, profile_id: 'pf_000003', state: 'starting' });
    env.fs.files.set(`/work/plan/.orch/out/old.json`, 'x');
    await prepareSessionDir(env.ctx, makeHandle(env, 's_00000001'), '/work/plan');
    expect(env.fs.files.has('/work/plan/.orch/out/old.json')).toBe(false);
    expect(await env.fs.exists('/work/plan/.orch/in')).toBe(true);
    expect([...env.fs.files.keys()].filter((k) => k.startsWith('/work/plan/.orch/in/'))).toEqual([]);
  });
});
