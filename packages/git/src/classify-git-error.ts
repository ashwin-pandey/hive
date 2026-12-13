import type { ExecResult } from '@orch/core/ports';
import type { Argv } from '@orch/core/types';
import { GitError, type GitErrorKind } from './git-error';

interface Rule {
  kind: GitErrorKind;
  test: (result: ExecResult) => boolean;
}

const stderrMatches = (pattern: RegExp) => (result: ExecResult) => pattern.test(result.stderr);

// Order matters: the first matching rule wins (git-spec.md section 7).
const RULES: readonly Rule[] = [
  { kind: 'timeout', test: (result) => result.timedOut === true },
  {
    kind: 'lock_busy',
    test: stderrMatches(/Unable to create '.*\.lock': File exists|Another git process seems to be running/i),
  },
  {
    kind: 'auth',
    test: stderrMatches(
      /Authentication failed|could not read (Username|Password)|terminal prompts disabled|Invalid username or password|Permission denied \(publickey\)|returned error: 40[13]|HTTP\/\d(\.\d)? 40[13]|Support for password authentication was removed|not logged in|gh auth login/i,
    ),
  },
  {
    kind: 'repo_not_found',
    test: stderrMatches(/Repository not found|does not appear to be a git repository|returned error: 404/i),
  },
  {
    kind: 'ref_missing',
    test: stderrMatches(/couldn't find remote ref|unknown revision|bad revision|not a valid object name|Needed a single revision/i),
  },
  {
    kind: 'push_rejected',
    test: stderrMatches(/\[rejected\]|non-fast-forward|GH006|hook declined|remote rejected/i),
  },
  {
    kind: 'disk_full',
    test: stderrMatches(/No space left on device|Disk quota exceeded/i),
  },
  {
    kind: 'network',
    test: stderrMatches(
      /Could not resolve host|Connection (timed out|reset by peer|refused)|Failed to connect|Operation timed out|early EOF|RPC failed|remote end hung up|returned error: 5\d\d|HTTP\/\d(\.\d)? 5\d\d|Temporary failure in name resolution|Network is unreachable|SSL_ERROR|GnuTLS recv error/i,
    ),
  },
];

/**
 * Maps a failed command to a GitError by its kind (git-spec.md section 7).
 * Returns null when the command succeeded (exit 0 and not timed out).
 * Pure: no I/O.
 */
export function classifyGitError(result: ExecResult, argv: Argv): GitError | null {
  if (result.exitCode === 0 && !result.timedOut) return null;
  const rule = RULES.find((candidate) => candidate.test(result));
  const kind: GitErrorKind = rule ? rule.kind : 'unknown';
  return new GitError(kind, 'git command failed: ' + kind, {
    argv,
    exitCode: result.exitCode,
    stderrTail: result.stderr,
  });
}
