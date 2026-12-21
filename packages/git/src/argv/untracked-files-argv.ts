const GIT = ['git', '-c', 'core.hooksPath=/dev/null', '-c', 'gc.auto=0'];

/** Every untracked file, one record each (no collapsed directories). Files under .orch/ and .claude/ are excluded by the mirror's info/exclude. */
export function untrackedFilesArgv(worktree: string): string[] {
  return [...GIT, '-C', worktree, '-c', 'core.quotepath=false', 'status', '--porcelain=v1', '-z', '--untracked-files=all'];
}
