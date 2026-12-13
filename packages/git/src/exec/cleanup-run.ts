import type { RunId } from '@orch/core/types';
import { worktreeListArgv } from '../argv/worktree-list-argv';
import { worktreePruneArgv } from '../argv/worktree-prune-argv';
import { worktreeRemoveArgv } from '../argv/worktree-remove-argv';
import { GitError } from '../git-error';
import type { GitContext } from './git-context';
import { runGit } from './run-git';

export async function cleanupRun(ctx: GitContext, runId: RunId): Promise<void> {
  const { mirror: M } = await ctx.runInfo(runId);
  const W = ctx.paths.runWorkDir(runId);
  await ctx.withMirrorLock(M, async () => {
    const list = await runGit(ctx, worktreeListArgv(M));
    const paths: string[] = [];
    for (const line of list.stdout.split('\n')) {
      if (line.startsWith('worktree ')) paths.push(line.slice('worktree '.length));
    }
    for (const path of paths) {
      if (path === W || path.startsWith(W + '/')) {
        try {
          await runGit(ctx, worktreeRemoveArgv(M, path));
        } catch (e) {
          if (!(e instanceof GitError)) throw e;
        }
      }
    }
    await ctx.deps.fs.rm(W, { recursive: true, force: true });
    await runGit(ctx, worktreePruneArgv(M));
  });
}
