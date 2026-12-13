const GIT = ['git', '-c', 'core.hooksPath=/dev/null', '-c', 'gc.auto=0'];

// Spec row F1: exit 0 means a merge is in progress in the worktree.
export function mergeHeadArgv(worktree: string): string[] {
  return [...GIT, '-C', worktree, 'rev-parse', '-q', '--verify', 'MERGE_HEAD'];
}
