const GIT = ['git', '-c', 'core.hooksPath=/dev/null', '-c', 'gc.auto=0'];

// Spec row H5: abort an in-progress merge in the merge worktree.
export function mergeAbortArgv(mergeWorktree: string): string[] {
  return [...GIT, '-C', mergeWorktree, 'merge', '--abort'];
}
