import type { RunId } from '@orch/core/types';
import type { EngineCtx } from '../engine-state';

/**
 * PRE check of `verify_ancestor`: the task branch must be contained in the run branch after `mergeTask`
 * returned `merged`. A git rejection counts as not merged (the merge job then records `merge_error`).
 */
export async function verifyMerged(ctx: EngineCtx, runId: RunId, taskBranch: string): Promise<boolean> {
  const runBranchName = `orch/${runId}/run`;
  try {
    return await ctx.deps.git.isAncestor(taskBranch, runBranchName, runId);
  } catch {
    return false;
  }
}
