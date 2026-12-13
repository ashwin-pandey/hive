import { dirname } from 'node:path';
import type { RunId } from '@orch/core/types';
import type { GitContext } from './git-context';
import type { MergeJournal } from './read-merge-journal';

export async function writeMergeJournal(ctx: GitContext, runId: RunId, journal: MergeJournal): Promise<void> {
  const file = ctx.paths.journalFile(runId);
  const fs = ctx.deps.fs;
  await fs.mkdir(dirname(file), { recursive: true });
  await fs.writeFile(file + '.tmp', JSON.stringify(journal));
  await fs.rename(file + '.tmp', file);
}
