// Spec row F4: final commit in a task worktree.
export function commitArgv(
  worktree: string,
  identity: { name: string; email: string },
  message: string,
  allowEmpty: boolean,
): string[] {
  const GIT = ['git', '-c', 'core.hooksPath=/dev/null', '-c', 'gc.auto=0'];
  const ID = [
    '-c',
    'user.name=' + identity.name,
    '-c',
    'user.email=' + identity.email,
    '-c',
    'commit.gpgsign=false',
  ];
  const argv = [
    ...GIT,
    '-C',
    worktree,
    ...ID,
    'commit',
    '--no-verify',
    '--no-gpg-sign',
    '-m',
    message,
  ];
  if (allowEmpty) argv.push('--allow-empty');
  return argv;
}
