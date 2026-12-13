import type { EffectCtx } from '../effect-types';

/**
 * POST effect: commits a `checkpoint: limit hit` snapshot of the task worktree after the transaction committed.
 * Never fatal: a failure is logged as job.error and the closure resolves normally.
 */
export function checkpointTask(ec: EffectCtx): void {
  const task = ec.task;
  if (!task) return;
  ec.post.push(async () => {
    try {
      await ec.ctx.deps.git.checkpointCommit(task.id);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      ec.ctx.deps.log.error('job.error', { job: 'checkpoint:' + task.id, error: message });
    }
  });
}
