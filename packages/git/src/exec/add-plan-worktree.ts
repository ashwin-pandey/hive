import type { RunId } from '@orch/core/types';
import { planWorktreeAddArgv } from '../argv/plan-worktree-add-argv';
import { worktreePruneArgv } from '../argv/worktree-prune-argv';
import { validatePlanFromRef } from '../validate/validate-plan-from-ref';
import type { GitContext } from './git-context';
import { probeWorktree } from './probe-worktree';
import { runGit } from './run-git';

export async function addPlanWorktree(
  ctx: GitContext,
  runId: RunId,
  fromRef: string,
): Promise<{ path: string }> {
  validatePlanFromRef(fromRef);
  const { mirror: M } = await ctx.runInfo(runId);
  return ctx.withMirrorLock(M, async () => {
    const PW = ctx.paths.planWorktree(runId);
    await runGit(ctx, worktreePruneArgv(M));
    if (await ctx.deps.fs.exists(PW)) {
      const p = await probeWorktree(ctx, M, PW, false);
      if (p.valid) return { path: PW };
      await ctx.deps.fs.rm(PW, { recursive: true, force: true });
    }
    await runGit(ctx, planWorktreeAddArgv(M, PW, fromRef));
    return { path: PW };
  });
}
