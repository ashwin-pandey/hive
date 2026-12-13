import type { RunId } from '@orch/core/types';
import { cleanUntrackedArgv } from '../argv/clean-untracked-argv';
import { isAncestorArgv } from '../argv/is-ancestor-argv';
import { resetHardArgv } from '../argv/reset-hard-argv';
import { revParseHeadArgv } from '../argv/rev-parse-head-argv';
import { GitError } from '../git-error';
import { deleteMergeJournal } from './delete-merge-journal';
import type { GitContext } from './git-context';
import { readMergeJournal } from './read-merge-journal';
import { runGit } from './run-git';

export async function recoverMergeJournal(ctx: GitContext, runId: RunId): Promise<void> {
  const j = await readMergeJournal(ctx, runId);
  if (j === null) return;
  if (j.phase === 'done') {
    await deleteMergeJournal(ctx, runId);
    return;
  }
  const { mirror } = await ctx.runInfo(runId);
  const mw = ctx.paths.mergeWorktree(runId);
  const head = await runGit(ctx, revParseHeadArgv(mw));
  const tip = head.stdout.trim();
  if (tip !== j.pre) {
    const anc = await runGit(ctx, isAncestorArgv(mirror, j.pre, tip), { okExit: [1] });
    if (anc.exitCode === 0) {
      await runGit(ctx, resetHardArgv(mw, j.pre));
    } else {
      throw new GitError('journal_inconsistent', `merge worktree HEAD ${tip} does not descend from journal pre ${j.pre}`, {
        paths: [ctx.paths.journalFile(runId)],
      });
    }
  }
  await runGit(ctx, cleanUntrackedArgv(mw));
  await deleteMergeJournal(ctx, runId);
}
