const GIT = ['git', '-c', 'core.hooksPath=/dev/null', '-c', 'gc.auto=0'];

// Spec row H3: no-fast-forward merge of a task branch in the merge worktree.
export function mergeNoFfArgv(
  mergeWorktree: string,
  identity: { name: string; email: string },
  taskBranch: string,
): string[] {
  const ID = [
    '-c',
    'user.name=' + identity.name,
    '-c',
    'user.email=' + identity.email,
    '-c',
    'commit.gpgsign=false',
  ];
  return [
    ...GIT,
    '-C',
    mergeWorktree,
    ...ID,
    'merge',
    '--no-ff',
    '--no-edit',
    '-m',
    'Merge ' + taskBranch,
    taskBranch,
  ];
}
