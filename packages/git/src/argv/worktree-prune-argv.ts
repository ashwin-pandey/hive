const GIT = ['git', '-c', 'core.hooksPath=/dev/null', '-c', 'gc.auto=0'];

// Spec row A7: prune.
export function worktreePruneArgv(mirror: string): string[] {
  return [...GIT, '-C', mirror, 'worktree', 'prune'];
}
