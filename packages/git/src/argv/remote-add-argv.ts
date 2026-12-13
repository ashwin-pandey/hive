const GIT = ['git', '-c', 'core.hooksPath=/dev/null', '-c', 'gc.auto=0'];

/** Spec row A4: `git -C <mirror> remote add origin <url>`. Pure; values are copied verbatim. */
export function remoteAddArgv(mirror: string, url: string): string[] {
  return [...GIT, '-C', mirror, 'remote', 'add', 'origin', url];
}
