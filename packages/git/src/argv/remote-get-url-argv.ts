const GIT = ['git', '-c', 'core.hooksPath=/dev/null', '-c', 'gc.auto=0'];

// Spec row A3: remote url.
export function remoteGetUrlArgv(mirror: string): string[] {
  return [...GIT, '-C', mirror, 'remote', 'get-url', 'origin'];
}
