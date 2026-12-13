import { isValidId } from '@orch/core/ids/is-valid-id';
import { runBranch } from '@orch/core/run-branch';
import { runIdOf } from '@orch/core/run-id-of';
import type { TaskId } from '@orch/core/types';
import { commitArgv } from '../argv/commit-argv';
import { diffQuietArgv } from '../argv/diff-quiet-argv';
import { mergeBaseArgv } from '../argv/merge-base-argv';
import { mergeHeadArgv } from '../argv/merge-head-argv';
import { revParseHeadArgv } from '../argv/rev-parse-head-argv';
import { stageAllArgv } from '../argv/stage-all-argv';
import { statusPorcelainArgv } from '../argv/status-porcelain-argv';
import { unmergedFilesArgv } from '../argv/unmerged-files-argv';
import { GitError } from '../git-error';
import { validateCommitMessage } from '../validate/validate-commit-message';
import type { GitContext } from './git-context';
import { runGit } from './run-git';

const MARKER = /^(<{7}|>{7})( |$)/m;

export async function finalCommit(
  ctx: GitContext,
  taskId: TaskId,
  message: string,
  allowEmpty: boolean,
): Promise<{ sha: string; empty: boolean }> {
  if (!isValidId('task', taskId)) {
    throw new GitError('invalid_input', `invalid task id: ${JSON.stringify(taskId)}`);
  }
  validateCommitMessage(message);

  const TW = ctx.paths.taskWorktree(taskId);
  const R = runBranch(runIdOf(taskId));
  const s = await ctx.deps.getSettings();
  const identity = { name: s.git_user_name, email: s.git_user_email };

  const inMerge = async (): Promise<boolean> =>
    (await runGit(ctx, mergeHeadArgv(TW), { okExit: [1] })).exitCode === 0;

  if (await inMerge()) {
    const un = await runGit(ctx, unmergedFilesArgv(TW));
    const paths: string[] = [];
    for (const rec of un.stdout.split('\0')) {
      const tab = rec.indexOf('\t');
      if (tab < 0) continue;
      const p = rec.slice(tab + 1);
      if (p !== '' && !paths.includes(p)) paths.push(p);
    }
    const conflicted: string[] = [];
    for (const p of paths) {
      const text = await ctx.deps.fs.readFile(TW + '/' + p).catch(() => '');
      if (MARKER.test(text)) conflicted.push(p);
    }
    if (conflicted.length > 0) {
      throw new GitError('unresolved_conflict', `unresolved conflict markers in ${conflicted.join(', ')}`, {
        paths: conflicted,
      });
    }
  }

  await runGit(ctx, stageAllArgv(TW));
  ctx.fault('finalCommit.afterAdd');

  const dirty = (await runGit(ctx, statusPorcelainArgv(TW))).stdout !== '';
  const merging = await inMerge();
  const needCommit = dirty || merging;

  const mbRes = await runGit(ctx, mergeBaseArgv(TW, R), { okExit: [1] });
  if (mbRes.exitCode === 1) {
    throw new GitError('no_merge_base', `no merge base between HEAD and ${R}`);
  }
  const mb = mbRes.stdout.trim();

  if (needCommit) {
    await runGit(ctx, commitArgv(TW, identity, message, false));
  } else {
    const head = (await runGit(ctx, revParseHeadArgv(TW))).stdout.trim();
    if (allowEmpty && head === mb) {
      await runGit(ctx, commitArgv(TW, identity, message, true));
    }
  }

  ctx.fault('finalCommit.afterCommit');
  const sha = (await runGit(ctx, revParseHeadArgv(TW))).stdout.trim();
  const empty = (await runGit(ctx, diffQuietArgv(TW, mb), { okExit: [1] })).exitCode === 0;
  return { sha, empty };
}
