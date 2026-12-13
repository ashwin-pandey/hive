import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdirSync, utimesSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { CrashSignal, RUN, RUN_BRANCH, makeRealGit, type RealGit } from '../helpers/real-git';

let h: RealGit;
beforeEach(async () => { h = await makeRealGit(); await h.prepare(); });
afterEach(() => { h.cleanup(); });

const URL1 = 'https://github.com/o/n/pull/1';
const prArgs = (): string[][] => h.gh.calls().filter((c) => c[0] === 'pr' && c[1] === 'create');

describe('createPr (item 35)', () => {
  it('prints G3 with --draft and returns the url', async () => {
    h.gh.setCreate(URL1);
    const r = await h.ops.createPr(RUN, 'ITT-1: Title', 'Body text');
    expect(r).toEqual({ url: URL1 });
    expect(prArgs()).toEqual([['pr', 'create', '--repo', 'o/n', '--base', 'main', '--head', RUN_BRANCH, '--title', 'ITT-1: Title', '--body', 'Body text', '--draft']]);
  });

  it('retries once without --draft when drafts are not supported', async () => {
    h.gh.setCreate(URL1, 'Draft pull requests are not supported in this repository');
    const r = await h.ops.createPr(RUN, 'T', 'B');
    expect(r.url).toBe(URL1);
    const calls = prArgs();
    expect(calls).toHaveLength(2);
    expect(calls[0]).toContain('--draft');
    expect(calls[1]).not.toContain('--draft');
  });

  it('returns an open pull request found by G2 without calling G3', async () => {
    h.gh.setList(JSON.stringify([{ url: URL1, state: 'OPEN' }]));
    expect(await h.ops.createPr(RUN, 'T', 'B')).toEqual({ url: URL1 });
    expect(prArgs()).toHaveLength(0);
  });

  it('crash after the create, then createPr again returns the existing pull request via findPr', async () => {
    h.gh.setCreate(URL1);
    h.crashAt('pr.afterCreate');
    await expect(h.ops.createPr(RUN, 'T', 'B')).rejects.toBeInstanceOf(CrashSignal);
    h.restart();
    h.gh.setList(JSON.stringify([{ url: URL1, state: 'OPEN' }]));
    expect(await h.ops.createPr(RUN, 'T', 'B')).toEqual({ url: URL1 });
    expect(prArgs()).toHaveLength(1);
  });
});

describe('findPr (item 36)', () => {
  it('null for [] and for only CLOSED pull requests; the OPEN one when several exist', async () => {
    expect(await h.ops.findPr(RUN)).toBeNull();
    h.gh.setList(JSON.stringify([{ url: 'https://github.com/o/n/pull/3', state: 'CLOSED' }]));
    expect(await h.ops.findPr(RUN)).toBeNull();
    h.gh.setList(JSON.stringify([{ url: 'https://github.com/o/n/pull/3', state: 'CLOSED' }, { url: URL1, state: 'OPEN' }]));
    expect(await h.ops.findPr(RUN)).toEqual({ url: URL1 });
  });
});

describe('lock handling (item 38)', () => {
  // A no-op fetch never takes a lock, so origin is advanced first; the fetch then updates refs/remotes/origin/main.
  const lock = (): string => join(h.mirror, 'refs/remotes/origin/main.lock');
  const placeLock = (): void => { mkdirSync(join(h.mirror, 'refs/remotes/origin'), { recursive: true }); writeFileSync(lock(), ''); };
  const ageSeconds = (s: number): void => { const t = Date.now() / 1000 - s; utimesSync(lock(), t, t); };

  it('a stale ref lock (older than 60 s) is removed and the command succeeds', async () => {
    await h.origin.advance('lock-1.txt', 'one\n', 'advance origin');
    placeLock();
    ageSeconds(120);
    await h.ops.fetchBase('o/n', 'main');
    expect(existsSync(lock())).toBe(false);
  });

  it('a fresh lock makes the command retry with delays [2000, 8000, 30000] and finally lock_busy, retryable', async () => {
    await h.origin.advance('lock-2.txt', 'two\n', 'advance origin');
    placeLock();
    h.sleeps.length = 0;
    await expect(h.ops.fetchBase('o/n', 'main')).rejects.toMatchObject({ kind: 'lock_busy', retryable: true });
    expect(h.sleeps).toEqual([2000, 8000, 30000]);
  });
});
