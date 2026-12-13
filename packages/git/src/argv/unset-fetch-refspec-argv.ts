const GIT = ['git', '-c', 'core.hooksPath=/dev/null', '-c', 'gc.auto=0'];

/** Spec row A6: `git -C <mirror> config --unset-all remote.origin.fetch`. Pure; values are copied verbatim. */
export function unsetFetchRefspecArgv(mirror: string): string[] {
  return [...GIT, '-C', mirror, 'config', '--unset-all', 'remote.origin.fetch'];
}
