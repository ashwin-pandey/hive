import type { RunId } from '@orch/core/types';
import { validateRefName } from '../validate/validate-ref-name';
import type { GitContext } from './git-context';
import { verifyRef } from './verify-ref';

export async function resolveRef(ctx: GitContext, runId: RunId, ref: string): Promise<string> {
  validateRefName(ref);
  const { mirror: M } = await ctx.runInfo(runId);
  return await verifyRef(ctx, M, ref);
}
