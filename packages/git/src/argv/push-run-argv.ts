const GIT = ['git', '-c', 'core.hooksPath=/dev/null', '-c', 'gc.auto=0'];

/** Spec row P1: push the run branch to origin without force. */
export function pushRunArgv(mirror: string, runBranch: string): string[] {
  const ref = 'refs/heads/' + runBranch;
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
    ref + ':' + ref,
  ];
}
