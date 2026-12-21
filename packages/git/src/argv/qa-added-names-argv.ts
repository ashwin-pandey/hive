const GIT = ['git', '-c', 'core.hooksPath=/dev/null', '-c', 'gc.auto=0'];

// Files added by each commit between the merge base and HEAD, grouped under the commit subject (marked by a leading \x01).
export function qaAddedNamesArgv(worktree: string, mergeBase: string): string[] {
  return [
    ...GIT,
    '-C',
    worktree,
    '-c',
    'core.quotepath=false',
    'log',
    '-z',
    '--diff-filter=A',
    '--name-only',
    '--no-renames',
    '--format=%x01%s',
    mergeBase + '..HEAD',
  ];
}

/** Subject of the commit the QA gate makes (engine run-qa-gate.ts). */
export const QA_COMMIT_SUBJECT = /^qa: add tests for t\d+$/;

/** Paths added by QA commits in the output of {@link qaAddedNamesArgv}. */
export function parseQaAddedNames(stdout: string): Set<string> {
  const added = new Set<string>();
  for (const chunk of stdout.split('\x01')) {
    const end = chunk.indexOf('\0');
    if (end < 0 || !QA_COMMIT_SUBJECT.test(chunk.slice(0, end))) continue;
    for (const p of chunk.slice(end + 1).split('\0')) {
      const path = p.replace(/^\n/, '');
      if (path !== '') added.add(path);
    }
  }
  return added;
}
