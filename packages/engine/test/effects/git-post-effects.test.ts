import { describe, it, expect } from 'vitest';
import { createTestEnv } from '../../src/testing/test-env';
import { makeEffectCtx } from '../../src/testing/make-effect-ctx';
import { seedRun, seedTask } from '../../src/testing/seed';
import { removeTaskWorktree } from '../../src/effects/remove-task-worktree';
import { deleteTaskBranch } from '../../src/effects/delete-task-branch';
import { checkpointTask } from '../../src/effects/checkpoint-task';

describe('git POST effects', () => {
  it('removeTaskWorktree queues a closure that removes the worktree; nothing runs before it is awaited', async () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'merging' });
    const ec = env.db.tx((t) => { const e = makeEffectCtx(env, t); removeTaskWorktree(e); return e; });
    expect(env.git.calls.length).toBe(0);
    await ec.post[0]!();
    expect(env.git.calls).toEqual([{ method: 'removeWorktree', args: ['r-000001.t1'] }]);
  });
  it('deleteTaskBranch removes the worktree first and then the branch', async () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'merging' });
    const ec = env.db.tx((t) => { const e = makeEffectCtx(env, t); deleteTaskBranch(e); return e; });
    await ec.post[0]!();
    expect(env.git.calls.map((c) => c.method)).toEqual(['removeWorktree', 'deleteTaskBranch']);
    expect(env.git.calls[1]!.args).toEqual(['r-000001.t1']);
  });
  it('checkpointTask commits a checkpoint and never fails: errors are logged', async () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'building' });
    const ec = env.db.tx((t) => { const e = makeEffectCtx(env, t); checkpointTask(e); return e; });
    await ec.post[0]!();
    expect(env.git.callsOf('checkpointCommit').length).toBe(1);
    env.git.failures.checkpointCommit = new Error('half-resolved merge');
    await expect(ec.post[0]!()).resolves.toBeUndefined();
    expect(env.log.find('job.error')[0]!.fields).toEqual({ job: 'checkpoint:r-000001.t1', error: 'half-resolved merge' });
  });
  it('queue nothing when the context has no task', () => {
    const env = createTestEnv();
    env.db.tx((t) => {
      for (const fn of [removeTaskWorktree, deleteTaskBranch, checkpointTask]) { const e = makeEffectCtx(env, t, { machine: 'run' }); fn(e); expect(e.post.length).toBe(0); }
    });
  });
});
