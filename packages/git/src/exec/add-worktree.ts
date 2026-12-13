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
import { runGit } from './run-git';
import { verifyRef } from './verify-ref';

const GIT = ['git', '-c', 'core.hooksPath=/dev/null', '-c', 'gc.auto=0'];

/**
 * Probe a directory: `undefined` when it is not a worktree of mirror `M`,
 * otherwise its checked-out branch (`null` when detached). Both paths are
 * resolved by git itself so symlinked temp dirs (/var vs /private/var) agree.
 */
export async function probeWorktreeBranch(
  ctx: GitContext,
  M: string,
  dir: string,
): Promise<string | null | undefined> {
  try {
    const mine = await runGit(ctx, [...GIT, '-C', dir, 'rev-parse', '--path-format=absolute', '--git-common-dir']);
    const theirs = await runGit(ctx, [...GIT, '-C', M, 'rev-parse', '--absolute-git-dir']);
    const a = mine.stdout.trim().replace(/\/+$/, '');
    const b = theirs.stdout.trim().replace(/\/+$/, '');
    if (a !== b) return undefined;
  } catch (e) {
    if (e instanceof GitError && e.kind !== 'spawn_failed') return undefined;
    throw e;
  }
  try {
    const res = await runGit(ctx, symbolicRefArgv(dir));
    return res.stdout.trim();
  } catch (e) {
    if (e instanceof GitError) return null;
    throw e;
  }
}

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
      const cur = await probeWorktreeBranch(ctx, M, TW);
      if (cur !== undefined) {
        if (cur === branch) return { path: TW };
        throw new GitError('worktree_branch_mismatch', `worktree ${TW} is on ${String(cur)}, expected ${branch}`);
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
