const GIT = ['git', '-c', 'core.hooksPath=/dev/null', '-c', 'gc.auto=0'];

// Spec row E3: names of paths changed between the merge base and HEAD.
export function diffNamesArgv(worktree: string, mergeBase: string): string[] {
  return [
    ...GIT,
    '-C',
    worktree,
    '-c',
    'core.quotepath=false',
    'diff',
    '--name-only',
    '-z',
    '--no-renames',
    mergeBase + '..HEAD',
  ];
}
