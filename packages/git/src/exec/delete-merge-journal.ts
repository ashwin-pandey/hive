import type { RunId } from '@orch/core/types';
import type { GitContext } from './git-context';

export async function deleteMergeJournal(ctx: GitContext, runId: RunId): Promise<void> {
  await ctx.deps.fs.rm(ctx.paths.journalFile(runId), { force: true });
}
