const GIT = ['git', '-c', 'core.hooksPath=/dev/null', '-c', 'gc.auto=0'];

// Spec row W2: force-delete a local task branch in the mirror.
export function branchDeleteArgv(mirror: string, branch: string): string[] {
  return [...GIT, '-C', mirror, 'branch', '-D', branch];
}
