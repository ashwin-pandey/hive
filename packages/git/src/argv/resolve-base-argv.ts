const GIT = ['git', '-c', 'core.hooksPath=/dev/null', '-c', 'gc.auto=0'];

/** Spec row B3: resolve the fetched base branch to a commit sha. */
export function resolveBaseArgv(mirror: string, base: string): string[] {
  return [
    ...GIT,
    '-C',
    mirror,
    'rev-parse',
    '--verify',
    'refs/remotes/origin/' + base + '^{commit}',
  ];
}
