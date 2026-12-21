import { repoAccessArgv } from '../argv/repo-access-argv';
import { validateRepo } from '../validate/validate-repo';
import type { GitContext } from './git-context';
import { runGit } from './run-git';

/** Throws a GitError (`repo_not_found`, `auth`, `network`, ...) when the repository cannot be read with the active gh login. */
export async function checkRepoAccess(ctx: GitContext, repo: string): Promise<void> {
  validateRepo(repo);
  await runGit(ctx, repoAccessArgv(ctx.remoteUrl(repo)), { timeoutMs: 30000 });
}
