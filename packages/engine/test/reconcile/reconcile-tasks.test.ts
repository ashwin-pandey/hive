import { describe, it, expect } from 'vitest';
import { createTestEnv } from '../../src/testing/test-env';
import { seedRun, seedTask, seedSession } from '../../src/testing/seed';
import { reconcileTasks } from '../../src/reconcile-tasks';

const wt = (env: ReturnType<typeof createTestEnv>, id: string) => env.deps.paths.taskWorktree(id as never);
describe('reconcileTasks', () => {
  it('R4: a building task with no open session is crashed with the orphan text (one infra attempt)', async () => {
    const env = createTestEnv();
    seedRun(env.db); seedTask(env.db, { n: 1, state: 'building' }); seedTask(env.db, { n: 2, state: 'building' });
    seedSession(env.db, { task_id: 'r-000001.t2', state: 'closed', outcome: 'crashed', exit_reason: 'exited' });
    seedSession(env.db, { task_id: 'r-000001.t2', state: 'running' });
    await reconcileTasks(env.ctx);
    expect(env.db.tables.tasks.get('r-000001.t1')).toMatchObject({ state: 'ready', infra_attempt: 1, last_failure: 'Orphaned task state at startup.' });
    expect(env.db.tables.tasks.get('r-000001.t2')!.state).toBe('building');
    expect(env.log.find('reconcile.step').map((l) => l.fields)).toEqual([{ n: 4, task: 'r-000001.t1', session: null, action: 'build_crashed' }]);
  });
  it('R4 also applies when the only session is ended (it will be processed, so the task is left alone)', async () => {
    const env = createTestEnv();
    seedRun(env.db); seedTask(env.db, { n: 1, state: 'building' });
    seedSession(env.db, { state: 'ended', outcome: 'done', exit_reason: 'exited' });
    await reconcileTasks(env.ctx);
    expect(env.db.tables.tasks.get('r-000001.t1')!.state).toBe('building');
  });
  it('R12: a merged task with a leftover worktree gets its worktree removed and its branch deleted; R13: skipped and cancelled lose the worktree', async () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'merged' }); seedTask(env.db, { n: 2, state: 'skipped' }); seedTask(env.db, { n: 3, state: 'cancelled' }); seedTask(env.db, { n: 4, state: 'merged' });
    for (const n of [1, 2, 3]) env.fs.files.set(`${wt(env, `r-000001.t${n}`)}/marker`, 'x');
    await reconcileTasks(env.ctx);
    expect(env.git.calls.map((c) => [c.method, c.args[0]])).toEqual([['removeWorktree', 'r-000001.t1'], ['deleteTaskBranch', 'r-000001.t1'], ['removeWorktree', 'r-000001.t2'], ['removeWorktree', 'r-000001.t3']]);
    expect(env.log.find('reconcile.step').map((l) => l.fields.n)).toEqual([12, 13, 13]);
  });
  it('tasks that can still run are never touched: ready, blocked, needs_you, checking, qa, merging', async () => {
    const env = createTestEnv();
    seedRun(env.db);
    (['ready', 'blocked', 'needs_you', 'checking', 'qa', 'merging'] as const).forEach((state, i) => { seedTask(env.db, { n: i + 1, state }); env.fs.files.set(`${wt(env, `r-000001.t${i + 1}`)}/marker`, 'x'); });
    await reconcileTasks(env.ctx);
    expect(env.git.calls).toEqual([]);
    expect(env.db.tables.events.length).toBe(0);
  });
  it('a failing git cleanup is logged and does not stop the others', async () => {
    const env = createTestEnv();
    seedRun(env.db); seedTask(env.db, { n: 1, state: 'skipped' }); seedTask(env.db, { n: 2, state: 'skipped' });
    for (const n of [1, 2]) env.fs.files.set(`${wt(env, `r-000001.t${n}`)}/marker`, 'x');
    env.git.failures.removeWorktree = new Error('busy');
    await reconcileTasks(env.ctx);
    expect(env.git.callsOf('removeWorktree').length).toBe(2);
    expect(env.log.find('job.error').length).toBe(2);
  });
});
