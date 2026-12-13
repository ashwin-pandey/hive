import { describe, expect, it } from 'vitest';
import { retryGit } from '../src/retry-git';
import { removeStaleLock } from '../src/remove-stale-lock';
import { GitError } from '../src/git-error';
import { makeMemFs } from './helpers/fake-exec';

const net = () => new GitError('network', 'net');

describe('retryGit', () => {
  it('returns the value without sleeping when fn succeeds', async () => {
    const sleeps: number[] = [];
    expect(await retryGit(async () => 7, async (ms) => { sleeps.push(ms); })).toBe(7);
    expect(sleeps).toEqual([]);
  });
  it('retries a retryable error and succeeds on the third try, sleeping 2000 then 8000', async () => {
    const sleeps: number[] = []; let n = 0;
    const v = await retryGit(async () => { n++; if (n < 3) throw net(); return 'ok'; }, async (ms) => { sleeps.push(ms); });
    expect(v).toBe('ok');
    expect(n).toBe(3);
    expect(sleeps).toEqual([2000, 8000]);
  });
  it('gives up after 4 attempts with delays [2000, 8000, 30000] and throws the last error (retryable)', async () => {
    const sleeps: number[] = []; let n = 0;
    const err = await retryGit(async () => { n++; throw new GitError('lock_busy', 'lock ' + n); }, async (ms) => { sleeps.push(ms); }).catch((e) => e);
    expect(n).toBe(4);
    expect(sleeps).toEqual([2000, 8000, 30000]);
    expect(err).toBeInstanceOf(GitError);
    expect(err.kind).toBe('lock_busy');
    expect(err.retryable).toBe(true);
    expect(err.message).toBe('lock 4');
  });
  it('throws a non-retryable GitError at once', async () => {
    const sleeps: number[] = []; let n = 0;
    await expect(retryGit(async () => { n++; throw new GitError('auth', 'no'); }, async (ms) => { sleeps.push(ms); })).rejects.toThrow('no');
    expect(n).toBe(1);
    expect(sleeps).toEqual([]);
  });
  it('throws a plain Error at once', async () => {
    let n = 0;
    await expect(retryGit(async () => { n++; throw new Error('plain'); }, async () => {})).rejects.toThrow('plain');
    expect(n).toBe(1);
  });
  it('calls beforeRetry with the error before each sleep', async () => {
    const log: string[] = []; let n = 0;
    await retryGit(async () => { n++; if (n < 3) throw net(); return 1; },
      async (ms) => { log.push('sleep ' + ms); },
      async (e) => { log.push('before ' + e.kind); });
    expect(log).toEqual(['before network', 'sleep 2000', 'before network', 'sleep 8000']);
  });
});

describe('removeStaleLock', () => {
  const LOCK = '/h/mirrors/o__n.git/index.lock';
  const err = (tail: string) => new GitError('lock_busy', 'x', { stderrTail: tail });
  const clock = { now: () => 1_000_000, mono: () => 0 };
  const msg = `fatal: Unable to create '${LOCK}': File exists.\n\nAnother git process seems to be running`;

  it('removes a lock older than 60 s and returns true', async () => {
    const fs = makeMemFs({ [LOCK]: { data: '', mtimeMs: 1_000_000 - 60_001 } });
    expect(await removeStaleLock(fs, clock, err(msg))).toBe(true);
    expect(fs.removed).toEqual([LOCK]);
  });
  it('keeps a lock that is exactly 60 s old or younger and returns false', async () => {
    const fs = makeMemFs({ [LOCK]: { data: '', mtimeMs: 1_000_000 - 60_000 } });
    expect(await removeStaleLock(fs, clock, err(msg))).toBe(false);
    expect(fs.removed).toEqual([]);
  });
  it('returns false when the message names no lock file or the file is missing', async () => {
    const fs = makeMemFs({});
    expect(await removeStaleLock(fs, clock, err('fatal: Another git process seems to be running'))).toBe(false);
    expect(await removeStaleLock(fs, clock, err(msg))).toBe(false);
    expect(fs.removed).toEqual([]);
  });
});
