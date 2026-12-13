import { isValidId } from '@orch/core/ids/is-valid-id';
import { runIdOf } from '@orch/core/run-id-of';
import { taskBranch } from '@orch/core/task-branch';
import type { TaskId } from '@orch/core/types';
import { branchExistsArgv } from '../argv/branch-exists-argv';
import { symbolicRefArgv } from '../argv/symbolic-ref-argv';
import { taskWorktreeExistingArgv } from '../argv/task-worktree-existing-argv';
import { taskWorktreeNewArgv } from '../argv/task-worktree-new-argv';
import { worktreePruneArgv } from '../argv/worktree-prune-argv';
import { GitError } from '../git-error';
import { validateTaskFromRef } from '../validate/validate-task-from-ref';
import type { GitContext } from './git-context';
import { probeWorktree } from './probe-worktree';
import { runGit } from './run-git';
import { verifyRef } from './verify-ref';

export async function addWorktree(
  ctx: GitContext,
  taskId: TaskId,
  branch: string,
  fromRef: string,
): Promise<{ path: string }> {
  if (!isValidId('task', taskId)) {
    throw new GitError('invalid_input', `invalid task id: ${JSON.stringify(taskId)}`);
  }
  if (branch !== taskBranch(taskId)) {
    throw new GitError('invalid_input', `branch ${JSON.stringify(branch)} is not the task branch`);
  }
  validateTaskFromRef(fromRef);

  const runId = runIdOf(taskId);
  const TW = ctx.paths.taskWorktree(taskId);
  const { mirror: M } = await ctx.runInfo(runId);

  return ctx.withMirrorLock(M, async () => {
    await runGit(ctx, worktreePruneArgv(M));

    if (await ctx.deps.fs.exists(TW)) {
      const p = await probeWorktree(ctx, M, TW, true);
      if (p.valid) {
        if (p.branch === branch) return { path: TW };
        throw new GitError('worktree_branch_mismatch', `worktree ${TW} is on ${String(p.branch)}, expected ${branch}`);
      }
      await ctx.deps.fs.rm(TW, { recursive: true, force: true });
      await runGit(ctx, worktreePruneArgv(M));
    }

    const exists = await runGit(ctx, branchExistsArgv(M, branch), { okExit: [1] });
    if (exists.exitCode === 0) {
      await runGit(ctx, taskWorktreeExistingArgv(M, TW, branch));
    } else {
      await verifyRef(ctx, M, fromRef);
      await runGit(ctx, taskWorktreeNewArgv(M, TW, branch, fromRef));
    }

    ctx.fault('worktree.afterAdd');

    const sym = await runGit(ctx, symbolicRefArgv(TW));
    if (sym.stdout.trim() !== branch) {
      throw new GitError('worktree_branch_mismatch', `worktree ${TW} is on ${sym.stdout.trim()}, expected ${branch}`);
    }
    return { path: TW };
  });
}
