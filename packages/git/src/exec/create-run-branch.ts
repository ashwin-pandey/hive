import { runBranch } from '@orch/core/run-branch';
import type { RunId } from '@orch/core/types';
import { createRunBranchArgv } from '../argv/create-run-branch-argv';
import { isAncestorArgv } from '../argv/is-ancestor-argv';
import { runBranchLookupArgv } from '../argv/run-branch-lookup-argv';
import { mergeWorktreeAddArgv } from '../argv/merge-worktree-add-argv';
import { shaExistsArgv } from '../argv/sha-exists-argv';
import { worktreePruneArgv } from '../argv/worktree-prune-argv';
import { GitError } from '../git-error';
import { validateSha } from '../validate/validate-sha';
import type { GitContext } from './git-context';
import { probeWorktreeBranch } from './add-worktree';
import { runGit } from './run-git';

export async function createRunBranch(ctx: GitContext, runId: RunId, baseSha: string): Promise<void> {
  validateSha(baseSha);
  const { mirror: M } = await ctx.runInfo(runId);
  const R = runBranch(runId);
  await ctx.withMirrorLock(M, async () => {
    await runGit(ctx, shaExistsArgv(M, baseSha));
    const lookup = await runGit(ctx, runBranchLookupArgv(M, R), { okExit: [1] });
    if (lookup.exitCode === 1) {
      await runGit(ctx, createRunBranchArgv(M, R, baseSha));
      ctx.fault('runBranch.afterUpdateRef');
      return;
    }
    const tip = lookup.stdout.trim();
    if (tip === baseSha) return;
    const anc = await runGit(ctx, isAncestorArgv(M, baseSha, tip), { okExit: [1] });
    if (anc.exitCode === 1) {
      throw new GitError('run_branch_diverged', `run branch ${R} at ${tip} does not contain base ${baseSha}`);
    }
  });
  await ctx.withMirrorLock(M, async () => {
    const MW = ctx.paths.mergeWorktree(runId);
    if (await ctx.deps.fs.exists(MW)) {
      if ((await probeWorktreeBranch(ctx, M, MW)) === R) return;
    }
    await runGit(ctx, worktreePruneArgv(M));
    if (await ctx.deps.fs.exists(MW)) {
      await ctx.deps.fs.rm(MW, { recursive: true, force: true });
    }
    await runGit(ctx, mergeWorktreeAddArgv(M, MW, R));
  });
}
