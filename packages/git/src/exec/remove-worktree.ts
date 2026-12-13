import { isValidId } from '@orch/core/ids/is-valid-id';
import { runIdOf } from '@orch/core/run-id-of';
import type { TaskId } from '@orch/core/types';
import { worktreePruneArgv } from '../argv/worktree-prune-argv';
import { worktreeRemoveArgv } from '../argv/worktree-remove-argv';
import { GitError } from '../git-error';
import type { GitContext } from './git-context';
import { runGit } from './run-git';

export async function removeWorktree(ctx: GitContext, taskId: TaskId): Promise<void> {
  if (!isValidId('task', taskId)) {
    throw new GitError('invalid_input', `invalid task id: ${String(taskId)}`);
  }
  const { mirror } = await ctx.runInfo(runIdOf(taskId));
  await ctx.withMirrorLock(mirror, async () => {
    const tw = ctx.paths.taskWorktree(taskId);
    if (await ctx.deps.fs.exists(tw)) {
      try {
        await runGit(ctx, worktreeRemoveArgv(mirror, tw));
      } catch (e) {
        if (!(e instanceof GitError)) throw e;
        await ctx.deps.fs.rm(tw, { recursive: true, force: true });
      }
    }
    ctx.fault('removeWorktree.afterRemove');
    await runGit(ctx, worktreePruneArgv(mirror));
  });
}
