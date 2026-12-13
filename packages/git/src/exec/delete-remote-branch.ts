import { deleteRemoteBranchArgv } from '../argv/delete-remote-branch-argv';
import { GitError } from '../git-error';
import { parseOrchBranch } from '../validate/parse-orch-branch';
import type { GitContext } from './git-context';
import { runGit } from './run-git';

export async function deleteRemoteBranch(ctx: GitContext, branch: string): Promise<void> {
  const { runId } = parseOrchBranch(branch);
  const { mirror } = await ctx.runInfo(runId);
  try {
    await runGit(ctx, deleteRemoteBranchArgv(mirror, branch), { timeoutMs: 120000 });
  } catch (e) {
    if (e instanceof GitError && /remote ref does not exist/i.test(e.stderrTail ?? '')) return;
    throw e;
  }
}
