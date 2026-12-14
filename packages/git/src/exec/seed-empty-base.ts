import { GitError } from '../git-error';
import type { GitContext } from './git-context';
import { runGit } from './run-git';

const GIT = ['git', '-c', 'core.hooksPath=/dev/null', '-c', 'gc.auto=0'];
const AUTH = ['-c', 'credential.helper=', '-c', 'credential.helper=!gh auth git-credential'];
/** The well-known empty tree: git knows it in every repository. */
const EMPTY_TREE = '4b825dc642cb6eb9a060e54bf8d69288fbee4904';

/**
 * A repository with no commits has no base branch, so no run branch and no pull request can exist.
 * When the remote has no branches at all, create an empty "Initial commit" on the base branch and push it.
 * Returns true when it seeded. Leaves a remote that has branches alone: a missing base there is a real error.
 */
export async function seedEmptyBase(ctx: GitContext, mirror: string, base: string): Promise<boolean> {
  const heads = await runGit(ctx, [...GIT, '-C', mirror, ...AUTH, 'ls-remote', '--heads', 'origin'], { timeoutMs: 120000 });
  if (heads.stdout.trim() !== '') return false;
  const s = await ctx.deps.getSettings();
  const made = await runGit(ctx, [
    ...GIT, '-C', mirror, '-c', 'user.name=' + s.git_user_name, '-c', 'user.email=' + s.git_user_email,
    'commit-tree', EMPTY_TREE, '-m', 'Initial commit',
  ]);
  const sha = made.stdout.trim();
  if (!/^[0-9a-f]{40}$/.test(sha)) throw new GitError('unknown', 'bad sha from commit-tree');
  await runGit(ctx, [...GIT, '-C', mirror, ...AUTH, 'push', '--no-verify', 'origin', sha + ':refs/heads/' + base], { timeoutMs: 120000 });
  return true;
}
