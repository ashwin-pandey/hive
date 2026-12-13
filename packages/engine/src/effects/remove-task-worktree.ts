import type { EffectCtx } from '../effect-types';

/** POST effect: removes the task worktree after the transaction committed. The branch is kept. */
export function removeTaskWorktree(ec: EffectCtx): void {
  const task = ec.task;
  if (!task) return;
  ec.post.push(async () => {
    await ec.ctx.deps.git.removeWorktree(task.id);
  });
}
