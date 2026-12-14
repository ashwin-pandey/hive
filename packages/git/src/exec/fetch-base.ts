import { GitError } from '../git-error';
import { checkRefFormatArgv } from '../argv/check-ref-format-argv';
import { fetchBaseArgv } from '../argv/fetch-base-argv';
import { resolveBaseArgv } from '../argv/resolve-base-argv';
import { validateBaseName } from '../validate/validate-base-name';
import { validateRepo } from '../validate/validate-repo';
import { validateSha } from '../validate/validate-sha';
import type { GitContext } from './git-context';
import { runGit } from './run-git';
import { seedEmptyBase } from './seed-empty-base';

export async function fetchBase(ctx: GitContext, repo: string, base: string): Promise<{ sha: string }> {
  validateRepo(repo);
  validateBaseName(base);
  const mirror = ctx.paths.mirrorDir(repo);
  return ctx.withMirrorLock(mirror, async () => {
    const check = await runGit(ctx, checkRefFormatArgv(base), { okExit: [1] });
    if (check.exitCode === 1) {
      throw new GitError('invalid_input', `invalid base branch name: ${base}`);
    }
    try {
      await runGit(ctx, fetchBaseArgv(mirror, base), { timeoutMs: 120000 });
    } catch (e) {
      // An empty repository has no base branch yet: create it with an empty initial commit, then fetch again.
      if (!(e instanceof GitError) || e.kind !== 'ref_missing' || !(await seedEmptyBase(ctx, mirror, base))) throw e;
      await runGit(ctx, fetchBaseArgv(mirror, base), { timeoutMs: 120000 });
    }
    ctx.fault('fetch.afterFetch');
    const resolved = await runGit(ctx, resolveBaseArgv(mirror, base));
    const sha = resolved.stdout.trim();
    try {
      validateSha(sha);
    } catch {
      throw new GitError('unknown', 'bad sha from rev-parse');
    }
    return { sha };
  });
}
