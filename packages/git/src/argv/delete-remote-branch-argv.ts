const GIT = ['git', '-c', 'core.hooksPath=/dev/null', '-c', 'gc.auto=0'];

/** Spec row P2: delete a remote branch on origin. */
export function deleteRemoteBranchArgv(mirror: string, branch: string): string[] {
  return [
    ...GIT,
    '-C',
    mirror,
    '-c',
    'credential.helper=',
    '-c',
    'credential.helper=!gh auth git-credential',
    'push',
    '--no-verify',
    'origin',
    '--delete',
    branch,
  ];
}
