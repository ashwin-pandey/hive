const GIT = ['git', '-c', 'core.hooksPath=/dev/null', '-c', 'gc.auto=0'];

// Spec row B1: validate base.
export function checkRefFormatArgv(base: string): string[] {
  return [...GIT, 'check-ref-format', 'refs/heads/' + base];
}
