import { isValidId } from '@orch/core/ids/is-valid-id';
import { runBranch } from '@orch/core/run-branch';
import { runIdOf } from '@orch/core/run-id-of';
import type { TaskId } from '@orch/core/types';
import { diffNamesArgv } from '../argv/diff-names-argv';
import { mergeBaseArgv } from '../argv/merge-base-argv';
import { parseQaAddedNames, qaAddedNamesArgv } from '../argv/qa-added-names-argv';
import { statusPorcelainArgv } from '../argv/status-porcelain-argv';
import { GitError } from '../git-error';
import type { GitContext } from './git-context';
import { runGit } from './run-git';

export async function diffNames(ctx: GitContext, taskId: TaskId): Promise<string[]> {
  if (!isValidId('task', taskId)) {
    throw new GitError('invalid_input', `invalid task id: ${String(taskId)}`);
  }
  const tw = ctx.paths.taskWorktree(taskId);
  const branch = runBranch(runIdOf(taskId));

  const status = await runGit(ctx, statusPorcelainArgv(tw));
  if (status.stdout !== '') {
    throw new GitError('dirty_worktree', `worktree has uncommitted changes: ${tw}`);
  }

  const mb = await runGit(ctx, mergeBaseArgv(tw, branch), { okExit: [1] });
  if (mb.exitCode === 1) {
    throw new GitError('no_merge_base', `no merge base between HEAD and ${branch}`);
  }

  const diff = await runGit(ctx, diffNamesArgv(tw, mb.stdout.trim()));
  const names = diff.stdout.split('\0').filter((s) => s !== '');

  // Test files the QA session committed are not the builder's work: a QA file that turns the merge red must be fixable
  // by the builder, so it is left out of the builder's scope, protected and empty-diff checks.
  const qa = await runGit(ctx, qaAddedNamesArgv(tw, mb.stdout.trim()));
  const qaAdded = parseQaAddedNames(qa.stdout);
  return [...new Set(names.filter((n) => !qaAdded.has(n)))].sort();
}
