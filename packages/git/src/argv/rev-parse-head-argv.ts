// Spec rows F5/H1: resolve HEAD of a worktree.
export function revParseHeadArgv(dir: string): string[] {
  const GIT = ['git', '-c', 'core.hooksPath=/dev/null', '-c', 'gc.auto=0'];
  return [...GIT, '-C', dir, 'rev-parse', 'HEAD'];
}
