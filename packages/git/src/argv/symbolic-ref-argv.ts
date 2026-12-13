const GIT = ['git', '-c', 'core.hooksPath=/dev/null', '-c', 'gc.auto=0'];

/** Spec row D4: worktree branch check. */
export function symbolicRefArgv(dir: string): string[] {
  return [...GIT, '-C', dir, 'symbolic-ref', '--short', 'HEAD'];
}
