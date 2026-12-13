import { runBranch } from '@orch/core/run-branch';
import type { RunId } from '@orch/core/types';
import { pushRunArgv } from '../argv/push-run-argv';
import { GitError } from '../git-error';
import type { GitContext } from './git-context';
import { runGit } from './run-git';

export async function pushRun(ctx: GitContext, runId: RunId): Promise<void> {
  const { mirror } = await ctx.runInfo(runId);
  const branch = runBranch(runId);
  const ref = 'refs/heads/' + branch;
  await ctx.withRunLock(runId, async () => {
    const local = (await runGit(ctx, ['git', '-C', mirror, 'rev-parse', '--verify', ref])).stdout.trim();
    const remoteOut = await runGit(
      ctx,
      ['git', '-c', 'credential.helper=', '-c', 'credential.helper=!gh auth git-credential', '-C', mirror, 'ls-remote', 'origin', ref],
      { timeoutMs: 120000 },
    );
    const remote = remoteOut.stdout.trim().split(/\s+/)[0] ?? '';
    if (remote === local) return;
    if (remote !== '') {
      throw new GitError('push_rejected', 'remote run branch moved independently: ' + branch, { retryable: false });
    }
    await runGit(ctx, pushRunArgv(mirror, branch), { timeoutMs: 120000 });
    ctx.fault('push.afterPush');
  });
}
