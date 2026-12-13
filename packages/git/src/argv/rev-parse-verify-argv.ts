/**
 * Row R1 (additive): verify that a ref resolves to a commit in the mirror.
 * Pure builder: no validation, no quoting; each value is one argv element.
 */
export function revParseVerifyArgv(mirror: string, ref: string): string[] {
  return [
    'git',
    '-c',
    'core.hooksPath=/dev/null',
    '-c',
    'gc.auto=0',
    '-C',
    mirror,
    'rev-parse',
    '--verify',
    ref + '^{commit}',
  ];
}
