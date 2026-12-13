const GIT = ['git', '-c', 'core.hooksPath=/dev/null', '-c', 'gc.auto=0'];

// Spec row D1: exit 0 when refs/heads/<branch> exists, exit 1 when missing.
export function branchExistsArgv(mirror: string, branch: string): string[] {
  return [...GIT, '-C', mirror, 'show-ref', '--verify', '--quiet', 'refs/heads/' + branch];
}
