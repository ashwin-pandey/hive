const GIT = ['git', '-c', 'core.hooksPath=/dev/null', '-c', 'gc.auto=0'];

/** Spec row A5: `git -C <mirror> remote set-url origin <url>`. Pure; values are copied verbatim. */
export function remoteSetUrlArgv(mirror: string, url: string): string[] {
  return [...GIT, '-C', mirror, 'remote', 'set-url', 'origin', url];
}
