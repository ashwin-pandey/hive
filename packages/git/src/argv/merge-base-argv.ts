const GIT = ['git', '-c', 'core.hooksPath=/dev/null', '-c', 'gc.auto=0'];

// Spec row E2: merge base of HEAD and the run branch.
export function mergeBaseArgv(worktree: string, runBranch: string): string[] {
  return [...GIT, '-C', worktree, 'merge-base', 'HEAD', runBranch];
}
