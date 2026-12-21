import { isValidId } from '@orch/core/ids/is-valid-id';
import type { TaskId } from '@orch/core/types';
import { untrackedFilesArgv } from '../argv/untracked-files-argv';
import { GitError } from '../git-error';
import type { GitContext } from './git-context';
import { runGit } from './run-git';

/**
 * Deletes every untracked file of the task worktree that is not in `keep` and returns what it deleted, sorted.
 * Used before QA's commit: a test QA wrote but did not list as kept (it could not run it, or it failed) must not reach the branch.
 * Tracked files are never touched.
 */
export async function discardUntracked(ctx: GitContext, taskId: TaskId, keep: string[]): Promise<string[]> {
  if (!isValidId('task', taskId)) {
    throw new GitError('invalid_input', `invalid task id: ${String(taskId)}`);
  }
  const tw = ctx.paths.taskWorktree(taskId);
  const status = await runGit(ctx, untrackedFilesArgv(tw));
  const kept = new Set(keep);
  const removed: string[] = [];
  for (const rec of status.stdout.split('\0')) {
    if (!rec.startsWith('?? ')) continue;
    const path = rec.slice(3);
    if (path === '' || path.startsWith('/') || path.split('/').includes('..') || kept.has(path)) continue;
    await ctx.deps.fs.rm(`${tw}/${path}`, { force: true });
    removed.push(path);
  }
  return removed.sort();
}
