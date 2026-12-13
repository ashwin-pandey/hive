const GIT = ['git', '-c', 'core.hooksPath=/dev/null', '-c', 'gc.auto=0'];

/** Spec row E1: dirty check. */
export function statusPorcelainArgv(worktree: string): string[] {
  return [...GIT, '-C', worktree, 'status', '--porcelain=v1', '-z', '--untracked-files=normal'];
}
