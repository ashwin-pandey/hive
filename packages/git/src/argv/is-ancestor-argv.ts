const GIT = ['git', '-c', 'core.hooksPath=/dev/null', '-c', 'gc.auto=0'];

// Spec row H2: ancestor check in the mirror.
export function isAncestorArgv(mirror: string, ancestor: string, descendant: string): string[] {
  return [...GIT, '-C', mirror, 'merge-base', '--is-ancestor', ancestor, descendant];
}
