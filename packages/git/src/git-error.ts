import type { Argv } from '@orch/core/types';

export type GitErrorKind =
  | 'network' | 'timeout' | 'lock_busy' | 'auth' | 'repo_not_found' | 'ref_missing' | 'push_rejected' | 'disk_full' | 'invalid_input'
  | 'dirty_worktree' | 'no_merge_base' | 'worktree_branch_mismatch' | 'run_branch_diverged' | 'journal_inconsistent'
  | 'unresolved_conflict' | 'merge_failed' | 'fast_test_spawn_failed' | 'spawn_failed' | 'unknown';

export interface GitErrorInit {
  retryable?: boolean;
  argv?: Argv;
  exitCode?: number | null;
  stderrTail?: string;
  paths?: string[];
}

const RETRYABLE_KINDS: ReadonlySet<GitErrorKind> = new Set<GitErrorKind>(['network', 'timeout', 'lock_busy']);
const STDERR_TAIL_MAX = 2000;

export class GitError extends Error {
  kind: GitErrorKind;
  retryable: boolean;
  argv: Argv;
  exitCode: number | null;
  stderrTail: string;
  paths: string[];

  constructor(kind: GitErrorKind, message: string, init: GitErrorInit = {}) {
    super(message);
    this.name = 'GitError';
    this.kind = kind;
    this.retryable = init.retryable ?? RETRYABLE_KINDS.has(kind);
    this.argv = init.argv ?? [];
    this.exitCode = init.exitCode ?? null;
    const tail = init.stderrTail ?? '';
    this.stderrTail = tail.length > STDERR_TAIL_MAX ? tail.slice(-STDERR_TAIL_MAX) : tail;
    this.paths = init.paths ?? [];
  }
}
