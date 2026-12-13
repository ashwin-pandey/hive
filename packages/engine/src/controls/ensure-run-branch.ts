import type { RunId } from '@orch/core/types';
import type { EngineCtx } from '../engine-state';

/** Makes sure the bare mirror exists, fetches the base branch and creates the run branch from its tip. */
export async function ensureRunBranch(ctx: EngineCtx, runId: RunId): Promise<void> {
  const run = ctx.deps.db.read.getRun(runId);
  if (run === null) throw new Error('run not found: ' + runId);
  await ctx.deps.git.ensureBare(run.repo);
  const { sha } = await ctx.deps.git.fetchBase(run.repo, run.base_branch);
  await ctx.deps.git.createRunBranch(runId, sha);
}
