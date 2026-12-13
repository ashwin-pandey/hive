const GIT = ['git', '-c', 'core.hooksPath=/dev/null', '-c', 'gc.auto=0'];

/** Spec row C1: look up the run branch; exit 1 when it is missing. */
export function runBranchLookupArgv(mirror: string, branch: string): string[] {
  return [
    ...GIT,
    '-C',
    mirror,
    'rev-parse',
    '--verify',
    '--quiet',
    'refs/heads/' + branch + '^{commit}',
  ];
}
