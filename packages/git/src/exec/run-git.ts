import type { ExecResult } from '@orch/core/ports';
import { classifyGitError } from '../classify-git-error';
import { GitError } from '../git-error';
import { removeStaleLock } from '../remove-stale-lock';
import { retryGit } from '../retry-git';
import type { GitContext } from './git-context';

export interface RunGitOptions {
  cwd?: string;
  timeoutMs?: number;
  env?: Record<string, string>;
  okExit?: number[] | 'any';
  retry?: boolean;
}

export async function runGit(ctx: GitContext, argv: string[], opts: RunGitOptions = {}): Promise<ExecResult> {
  const attempt = async (): Promise<ExecResult> => {
    let result: ExecResult;
    try {
      result = await ctx.deps.exec.run(argv, {
        cwd: opts.cwd ?? ctx.deps.home,
        env: opts.env ?? ctx.orchEnv,
        timeoutMs: opts.timeoutMs ?? 60000,
        maxOutputBytes: 1048576,
      });
    } catch (e) {
      throw new GitError('spawn_failed', e instanceof Error ? e.message : String(e), { argv });
    }
    if (opts.okExit === 'any') return result;
    const okCodes = opts.okExit ?? [];
    const good = !result.timedOut && (result.exitCode === 0 || (result.exitCode !== null && okCodes.includes(result.exitCode)));
    if (good) return result;
    throw (
      classifyGitError(result, argv) ??
      new GitError('unknown', 'git command failed: unknown', { argv, exitCode: result.exitCode, stderrTail: result.stderr })
    );
  };

  if (opts.retry === false || opts.okExit === 'any') return attempt();
  return retryGit(attempt, (ms) => ctx.sleep(ms), async (err) => {
    if (err.kind === 'lock_busy') await removeStaleLock(ctx.deps.fs, ctx.deps.clock, err);
  });
}
