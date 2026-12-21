const GIT = ['git', '-c', 'core.hooksPath=/dev/null', '-c', 'gc.auto=0'];

/** Reads the remote's refs without a clone, with the same gh credential helper as the base fetch. An empty repository answers with no refs and exit 0. */
export function repoAccessArgv(remoteUrl: string): string[] {
  return [...GIT, '-c', 'credential.helper=', '-c', 'credential.helper=!gh auth git-credential', 'ls-remote', '--heads', remoteUrl];
}
