const GIT = ['git', '-c', 'core.hooksPath=/dev/null', '-c', 'gc.auto=0'];

/** Spec row W1: force-remove a worktree of the mirror. */
export function worktreeRemoveArgv(mirror: string, worktree: string): string[] {
  return [...GIT, '-C', mirror, 'worktree', 'remove', '--force', worktree];
}
