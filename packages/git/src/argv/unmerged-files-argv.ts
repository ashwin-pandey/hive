const GIT = ['git', '-c', 'core.hooksPath=/dev/null', '-c', 'gc.auto=0'];

// Spec row F2: list unmerged index entries (NUL-terminated records).
export function unmergedFilesArgv(worktree: string): string[] {
  return [...GIT, '-C', worktree, 'ls-files', '-u', '-z'];
}
