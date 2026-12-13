/**
 * Whether a repo-relative path is reserved: the agent may never change it.
 * Reserved paths are `.git` itself, anything under `.git/`, and anything under `.orch/`.
 * The comparison is exact and case sensitive; the path is not normalized.
 */
export function isReservedPath(path: string): boolean {
  return path === '.git' || path.startsWith('.git/') || path.startsWith('.orch/');
}
