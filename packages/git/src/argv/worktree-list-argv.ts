const GIT = ['git', '-c', 'core.hooksPath=/dev/null', '-c', 'gc.auto=0'];

// Spec row W3: list worktrees of the mirror in porcelain form.
export function worktreeListArgv(mirror: string): string[] {
  return [...GIT, '-C', mirror, 'worktree', 'list', '--porcelain'];
}
