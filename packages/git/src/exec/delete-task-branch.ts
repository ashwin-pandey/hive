import { isValidId } from '@orch/core/ids/is-valid-id';
import { runIdOf } from '@orch/core/run-id-of';
import { taskBranch } from '@orch/core/task-branch';
import type { TaskId } from '@orch/core/types';
import { branchDeleteArgv } from '../argv/branch-delete-argv';
import { branchExistsArgv } from '../argv/branch-exists-argv';
import { GitError } from '../git-error';
import type { GitContext } from './git-context';
import { runGit } from './run-git';

export async function deleteTaskBranch(ctx: GitContext, taskId: TaskId): Promise<void> {
  if (!isValidId('task', taskId)) {
    throw new GitError('invalid_input', `invalid task id: ${String(taskId)}`);
  }
  const { mirror } = await ctx.runInfo(runIdOf(taskId));
  await ctx.withMirrorLock(mirror, async () => {
    const branch = taskBranch(taskId);
    const res = await runGit(ctx, branchExistsArgv(mirror, branch), { okExit: [1] });
    if (res.exitCode === 1) return;
    await runGit(ctx, branchDeleteArgv(mirror, branch));
  });
}
