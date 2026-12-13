const GIT = ['git', '-c', 'core.hooksPath=/dev/null', '-c', 'gc.auto=0'];

// Spec row E4: name-status of paths changed since a sha, up to HEAD.
export function diffNameStatusArgv(worktree: string, sinceSha: string): string[] {
  return [
    ...GIT,
    '-C',
    worktree,
    '-c',
    'core.quotepath=false',
    'diff',
    '--name-status',
    '-z',
    '--no-renames',
    sinceSha + '..HEAD',
  ];
}
