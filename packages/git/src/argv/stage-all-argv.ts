// Spec row F3: stage all changes in a task worktree.
export function stageAllArgv(worktree: string): string[] {
  const GIT = ['git', '-c', 'core.hooksPath=/dev/null', '-c', 'gc.auto=0'];
  return [...GIT, '-C', worktree, 'add', '-A'];
}
