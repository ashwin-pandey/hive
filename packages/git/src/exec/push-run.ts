import { runBranch } from '@orch/core/run-branch';
import type { RunId } from '@orch/core/types';
import { pushRunArgv } from '../argv/push-run-argv';
import type { GitContext } from './git-context';
import { runGit } from './run-git';

export async function pushRun(ctx: GitContext, runId: RunId): Promise<void> {
  const { mirror } = await ctx.runInfo(runId);
  const branch = runBranch(runId);
  await ctx.withRunLock(runId, async () => {
    await runGit(ctx, pushRunArgv(mirror, branch), { timeoutMs: 120000 });
    ctx.fault('push.afterPush');
  });
}
