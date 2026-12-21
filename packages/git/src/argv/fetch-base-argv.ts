const GIT = ['git', '-c', 'core.hooksPath=/dev/null', '-c', 'gc.auto=0'];

// Spec row B2: fetch base.
export function fetchBaseArgv(mirror: string, base: string): string[] {
  return [
    ...GIT,
    '-C',
    mirror,
    '-c',
    'credential.helper=',
    '-c',
    'credential.helper=!gh auth git-credential',
    '-c',
    'fetch.prune=false',
    '-c',
    'fetch.pruneTags=false',
    'fetch',
    '--no-tags',
    '--no-write-fetch-head',
    'origin',
    '+refs/heads/' + base + ':refs/remotes/origin/' + base,
  ];
}
