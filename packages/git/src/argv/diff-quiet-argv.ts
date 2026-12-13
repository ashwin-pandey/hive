const GIT = ['git', '-c', 'core.hooksPath=/dev/null', '-c', 'gc.auto=0'];

// Spec row E5: exit 0 means identical trees between the merge base and HEAD.
export function diffQuietArgv(worktree: string, mergeBase: string): string[] {
  return [...GIT, '-C', worktree, 'diff', '--quiet', mergeBase + '..HEAD'];
}
