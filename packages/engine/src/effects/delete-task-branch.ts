import type { EffectCtx } from '../effect-types';

/** POST effect: removes the task worktree, then deletes the task branch, after the transaction committed. */
export function deleteTaskBranch(ec: EffectCtx): void {
  const task = ec.task;
  if (!task) return;
  ec.post.push(async () => {
    const git = ec.ctx.deps.git;
    await git.removeWorktree(task.id);
    await git.deleteTaskBranch(task.id);
  });
}
