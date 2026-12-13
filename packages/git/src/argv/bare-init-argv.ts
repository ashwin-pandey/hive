const GIT = ['git', '-c', 'core.hooksPath=/dev/null', '-c', 'gc.auto=0'];

// Spec row A2: bare init.
export function bareInitArgv(mirror: string): string[] {
  return [...GIT, 'init', '--bare', '--initial-branch=main', mirror];
}
