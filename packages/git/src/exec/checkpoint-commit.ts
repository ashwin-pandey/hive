import type { TaskId } from '@orch/core/types';
import { commitArgv } from '../argv/commit-argv';
import { mergeHeadArgv } from '../argv/merge-head-argv';
import { revParseHeadArgv } from '../argv/rev-parse-head-argv';
import { stageAllArgv } from '../argv/stage-all-argv';
import { statusPorcelainArgv } from '../argv/status-porcelain-argv';
import { unmergedFilesArgv } from '../argv/unmerged-files-argv';
import type { GitContext } from './git-context';
import { runGit } from './run-git';

export async function checkpointCommit(ctx: GitContext, taskId: TaskId): Promise<{ sha: string | null }> {
  const TW = ctx.paths.taskWorktree(taskId);
  const s = await ctx.deps.getSettings();
  const identity = { name: s.git_user_name, email: s.git_user_email };

  const unmerged = await runGit(ctx, unmergedFilesArgv(TW));
  if (unmerged.stdout.split('\0').some((r) => r !== '')) return { sha: null };

  await runGit(ctx, stageAllArgv(TW));
  ctx.fault('checkpoint.afterAdd');

  const status = await runGit(ctx, statusPorcelainArgv(TW));
  const dirty = status.stdout !== '';
  const mh = await runGit(ctx, mergeHeadArgv(TW), { okExit: [1] });
  const merging = mh.exitCode === 0;
  if (!dirty && !merging) return { sha: null };

  await runGit(ctx, commitArgv(TW, identity, 'checkpoint: limit hit', false));
  const head = await runGit(ctx, revParseHeadArgv(TW));
  return { sha: head.stdout.trim() };
}
