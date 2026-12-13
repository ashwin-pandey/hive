const GIT = ['git', '-c', 'core.hooksPath=/dev/null', '-c', 'gc.auto=0'];

/** Spec row D5: worktree valid. */
export function gitCommonDirArgv(dir: string): string[] {
  return [...GIT, '-C', dir, 'rev-parse', '--git-common-dir'];
}
