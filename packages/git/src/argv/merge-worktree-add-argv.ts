const GIT = ['git', '-c', 'core.hooksPath=/dev/null', '-c', 'gc.auto=0'];

// Spec row C4: add the merge worktree on an existing branch (no -b).
export function mergeWorktreeAddArgv(mirror: string, mergeWorktree: string, branch: string): string[] {
  return [...GIT, '-C', mirror, 'worktree', 'add', '--quiet', mergeWorktree, branch];
}
