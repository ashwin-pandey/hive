const GIT = ['git', '-c', 'core.hooksPath=/dev/null', '-c', 'gc.auto=0'];

// Spec row D2: task worktree on a new branch.
export function taskWorktreeNewArgv(mirror: string, worktree: string, branch: string, fromRef: string): string[] {
  return [...GIT, '-C', mirror, 'worktree', 'add', '--quiet', '--no-track', '-b', branch, worktree, fromRef];
}
