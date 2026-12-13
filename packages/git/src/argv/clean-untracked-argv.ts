const GIT = ['git', '-c', 'core.hooksPath=/dev/null', '-c', 'gc.auto=0'];

// Spec row H7: remove untracked files and directories (no -x: ignored caches survive).
export function cleanUntrackedArgv(mergeWorktree: string): string[] {
  return [...GIT, '-C', mergeWorktree, 'clean', '-fdq'];
}
