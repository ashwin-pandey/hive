import { isValidId } from '@orch/core/ids/is-valid-id';
import type { TaskId } from '@orch/core/types';
import { diffNameStatusArgv } from '../argv/diff-name-status-argv';
import { GitError } from '../git-error';
import { validateSha } from '../validate/validate-sha';
import type { GitContext } from './git-context';
import { runGit } from './run-git';

export async function diffStatusSince(
  ctx: GitContext,
  taskId: TaskId,
  sinceSha: string,
): Promise<Array<{ status: string; path: string }>> {
  if (!isValidId('task', taskId)) {
    throw new GitError('invalid_input', `invalid task id: ${String(taskId)}`);
  }
  validateSha(sinceSha);
  const tw = ctx.paths.taskWorktree(taskId);
  const res = await runGit(ctx, diffNameStatusArgv(tw, sinceSha));
  const parts = res.stdout.split('\0');
  if (parts.length > 0 && parts[parts.length - 1] === '') parts.pop();
  const out: Array<{ status: string; path: string }> = [];
  for (let i = 0; i + 1 < parts.length; i += 2) {
    out.push({ status: parts[i] as string, path: parts[i + 1] as string });
  }
  return out;
}
