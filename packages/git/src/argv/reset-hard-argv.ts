const GIT = ['git', '-c', 'core.hooksPath=/dev/null', '-c', 'gc.auto=0'];

// Spec row H6: roll the merge worktree back to the pre-merge sha (also clears merge state).
export function resetHardArgv(mergeWorktree: string, pre: string): string[] {
  return [...GIT, '-C', mergeWorktree, 'reset', '--hard', pre];
}
