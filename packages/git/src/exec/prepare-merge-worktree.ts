import { runBranch } from '@orch/core/run-branch';
import type { RunId } from '@orch/core/types';
import { mergeWorktreeAddArgv } from '../argv/merge-worktree-add-argv';
import { worktreePruneArgv } from '../argv/worktree-prune-argv';
import type { GitContext } from './git-context';
import { probeWorktree } from './probe-worktree';
import { runGit } from './run-git';

export async function prepareMergeWorktree(ctx: GitContext, runId: RunId): Promise<{ path: string }> {
  const { mirror: M } = await ctx.runInfo(runId);
  return ctx.withMirrorLock(M, async () => {
    const MW = ctx.paths.mergeWorktree(runId);
    const R = runBranch(runId);
    if (await ctx.deps.fs.exists(MW)) {
      const p = await probeWorktree(ctx, M, MW, true);
      if (p.valid && p.branch === R) return { path: MW };
    }
    await runGit(ctx, worktreePruneArgv(M));
    if (await ctx.deps.fs.exists(MW)) {
      await ctx.deps.fs.rm(MW, { recursive: true, force: true });
    }
    await runGit(ctx, mergeWorktreeAddArgv(M, MW, R));
    return { path: MW };
  });
}
