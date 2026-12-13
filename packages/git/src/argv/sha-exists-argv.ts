const GIT = ['git', '-c', 'core.hooksPath=/dev/null', '-c', 'gc.auto=0'];

/** Spec row C2: check that a sha names an existing commit. */
export function shaExistsArgv(mirror: string, sha: string): string[] {
  return [...GIT, '-C', mirror, 'cat-file', '-e', sha + '^{commit}'];
}
