import { revParseVerifyArgv } from '../argv/rev-parse-verify-argv';
import { GitError } from '../git-error';
import type { GitContext } from './git-context';
import { runGit } from './run-git';

export async function verifyRef(ctx: GitContext, mirror: string, ref: string): Promise<string> {
  try {
    const res = await runGit(ctx, revParseVerifyArgv(mirror, ref));
    return res.stdout.trim();
  } catch (e) {
    if (e instanceof GitError && e.kind !== 'spawn_failed' && !e.retryable) {
      throw new GitError('ref_missing', 'cannot resolve ' + ref, {
        argv: e.argv,
        exitCode: e.exitCode,
        stderrTail: e.stderrTail,
      });
    }
    throw e;
  }
}
