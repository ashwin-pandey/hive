const GIT = ['git', '-c', 'core.hooksPath=/dev/null', '-c', 'gc.auto=0'];

// Spec row H4: list unmerged (conflicted) paths in the merge worktree.
export function unmergedAfterMergeArgv(mergeWorktree: string): string[] {
  return [...GIT, '-C', mergeWorktree, 'diff', '--name-only', '--diff-filter=U', '-z'];
}
