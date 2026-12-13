const GIT = ['git', '-c', 'core.hooksPath=/dev/null', '-c', 'gc.auto=0'];

// Spec row D3: task worktree on an existing branch.
export function taskWorktreeExistingArgv(mirror: string, worktree: string, branch: string): string[] {
  return [...GIT, '-C', mirror, 'worktree', 'add', '--quiet', worktree, branch];
}
