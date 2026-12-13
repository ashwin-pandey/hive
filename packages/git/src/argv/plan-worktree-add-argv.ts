const GIT = ['git', '-c', 'core.hooksPath=/dev/null', '-c', 'gc.auto=0'];

// Spec row 5.4b: detached read-only plan worktree.
export function planWorktreeAddArgv(mirror: string, planWorktree: string, fromRef: string): string[] {
  return [...GIT, '-C', mirror, 'worktree', 'add', '--quiet', '--detach', planWorktree, fromRef];
}
