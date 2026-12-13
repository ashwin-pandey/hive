const GIT = ['git', '-c', 'core.hooksPath=/dev/null', '-c', 'gc.auto=0'];

// Spec row C3: create the run branch at baseSha; the all-zero old value means it must not exist yet.
export function createRunBranchArgv(mirror: string, branch: string, baseSha: string): string[] {
  return [...GIT, '-C', mirror, 'update-ref', 'refs/heads/' + branch, baseSha, '0000000000000000000000000000000000000000'];
}
