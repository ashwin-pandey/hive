const GIT = ['git', '-c', 'core.hooksPath=/dev/null', '-c', 'gc.auto=0'];

// Spec row A1: bare probe.
export function bareProbeArgv(mirror: string): string[] {
  return [...GIT, '-C', mirror, 'rev-parse', '--is-bare-repository'];
}
