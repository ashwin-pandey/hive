import { describe, expect, it } from 'vitest';
import { GitError } from '../src/git-error';
import type { GitErrorKind } from '../src/git-error';

describe('GitError', () => {
  it('is an Error with name GitError and the given kind and message', () => {
    const e = new GitError('ref_missing', 'no such ref');
    expect(e).toBeInstanceOf(Error);
    expect(e).toBeInstanceOf(GitError);
    expect(e.name).toBe('GitError');
    expect(e.message).toBe('no such ref');
    expect(e.kind).toBe('ref_missing');
  });
  it('defaults: argv [], exitCode null, stderrTail "", paths []', () => {
    const e = new GitError('unknown', 'x');
    expect(e.argv).toEqual([]);
    expect(e.exitCode).toBeNull();
    expect(e.stderrTail).toBe('');
    expect(e.paths).toEqual([]);
  });
  it('retryable defaults to true only for network, timeout and lock_busy', () => {
    const retry: GitErrorKind[] = ['network', 'timeout', 'lock_busy'];
    const rest: GitErrorKind[] = ['auth', 'repo_not_found', 'ref_missing', 'push_rejected', 'disk_full', 'invalid_input', 'dirty_worktree',
      'no_merge_base', 'worktree_branch_mismatch', 'run_branch_diverged', 'journal_inconsistent', 'unresolved_conflict', 'merge_failed',
      'fast_test_spawn_failed', 'spawn_failed', 'unknown'];
    for (const k of retry) expect(new GitError(k, 'm').retryable).toBe(true);
    for (const k of rest) expect(new GitError(k, 'm').retryable).toBe(false);
  });
  it('init values override the defaults', () => {
    const e = new GitError('lock_busy', 'm', { retryable: false, argv: ['git', 'x'], exitCode: 128, stderrTail: 'boom', paths: ['a.ts'] });
    expect(e.retryable).toBe(false);
    expect(e.argv).toEqual(['git', 'x']);
    expect(e.exitCode).toBe(128);
    expect(e.stderrTail).toBe('boom');
    expect(e.paths).toEqual(['a.ts']);
  });
  it('keeps only the last 2000 characters of stderrTail', () => {
    const long = 'a'.repeat(1500) + 'b'.repeat(1500);
    const e = new GitError('unknown', 'm', { stderrTail: long });
    expect(e.stderrTail.length).toBe(2000);
    expect(e.stderrTail).toBe(long.slice(-2000));
  });
});
