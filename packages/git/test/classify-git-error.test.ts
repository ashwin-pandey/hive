import { describe, expect, it } from 'vitest';
import { classifyGitError } from '../src/classify-git-error';
import { GitError } from '../src/git-error';
import { result } from './helpers/fake-exec';

const argv = ['git', 'fetch'];
const rows: Array<[string, string, boolean]> = [
  ['lock_busy', "fatal: Unable to create '/h/mirrors/o__n.git/index.lock': File exists.", true],
  ['lock_busy', 'fatal: Another git process seems to be running in this repository', true],
  ['auth', "fatal: could not read Username for 'https://github.com': terminal prompts disabled", false],
  ['auth', 'remote: Invalid username or password.', false],
  ['auth', 'git@github.com: Permission denied (publickey).', false],
  ['auth', 'fatal: unable to access: The requested URL returned error: 403', false],
  ['auth', 'You are not logged in to any hosts. To log in, run: gh auth login', false],
  ['repo_not_found', 'remote: Repository not found.', false],
  ['repo_not_found', 'fatal: /x does not appear to be a git repository', false],
  ['repo_not_found', 'fatal: unable to access: The requested URL returned error: 404', false],
  ['ref_missing', "fatal: couldn't find remote ref refs/heads/zzz", false],
  ['ref_missing', 'fatal: bad revision abc', false],
  ['ref_missing', 'fatal: Needed a single revision', false],
  ['push_rejected', ' ! [rejected]        main -> main (non-fast-forward)', false],
  ['push_rejected', 'remote: error: GH006: Protected branch update failed', false],
  ['disk_full', 'error: unable to write file: No space left on device', false],
  ['network', 'fatal: unable to access: Could not resolve host: github.com', true],
  ['network', 'fatal: the remote end hung up unexpectedly', true],
  ['network', 'error: RPC failed; curl 56 GnuTLS recv error', true],
  ['network', 'fatal: unable to access: The requested URL returned error: 502', true],
  ['unknown', 'fatal: something odd happened', false],
];

describe('classifyGitError', () => {
  it('returns null for exit code 0', () => {
    expect(classifyGitError(result({ exitCode: 0 }), argv)).toBeNull();
  });
  for (const [kind, stderr, retryable] of rows) {
    it(`${kind}: ${stderr.slice(0, 40)}`, () => {
      const e = classifyGitError(result({ exitCode: 128, stderr }), argv);
      expect(e).toBeInstanceOf(GitError);
      expect(e?.kind).toBe(kind);
      expect(e?.retryable).toBe(retryable);
      expect(e?.exitCode).toBe(128);
      expect(e?.argv).toEqual(argv);
      expect(e?.stderrTail).toBe(stderr);
    });
  }
  it('HTTP/1.1 503 is a retryable network error', () => {
    const e = classifyGitError(result({ exitCode: 128, stderr: 'HTTP/1.1 503 Service Unavailable' }), argv);
    expect(e?.kind).toBe('network');
    expect(e?.retryable).toBe(true);
  });
  it('timeout comes first, even with exit code 0 or a null exit code', () => {
    const a = classifyGitError(result({ exitCode: null, timedOut: true, stderr: 'Repository not found' }), argv);
    expect(a?.kind).toBe('timeout');
    expect(a?.retryable).toBe(true);
    expect(classifyGitError(result({ exitCode: 0, timedOut: true }), argv)?.kind).toBe('timeout');
  });
  it('first match wins: auth beats network, repo_not_found beats push_rejected', () => {
    expect(classifyGitError(result({ exitCode: 128, stderr: 'terminal prompts disabled\nCould not resolve host' }), argv)?.kind).toBe('auth');
    expect(classifyGitError(result({ exitCode: 1, stderr: 'Repository not found\n[rejected]' }), argv)?.kind).toBe('repo_not_found');
  });
  it('matching ignores case', () => {
    expect(classifyGitError(result({ exitCode: 128, stderr: 'REPOSITORY NOT FOUND' }), argv)?.kind).toBe('repo_not_found');
  });
  it('a signal exit (null code, not timed out) is unknown; stderrTail keeps the last 2000 chars', () => {
    const stderr = 'x'.repeat(2500) + 'END';
    const e = classifyGitError(result({ exitCode: null, signal: 'SIGKILL', stderr }), argv);
    expect(e?.kind).toBe('unknown');
    expect(e?.stderrTail).toBe(stderr.slice(-2000));
  });
});
