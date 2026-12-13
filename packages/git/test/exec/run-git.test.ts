import { describe, expect, it } from 'vitest';
import { runGit } from '../../src/exec/run-git';
import { GitError } from '../../src/git-error';
import { makeHarness } from '../helpers/harness';

const argv = ['git', 'status'];
const LOCK = '/h/mirrors/o__n.git/index.lock';
const lockMsg = `fatal: Unable to create '${LOCK}': File exists.`;
const catchErr = (p: Promise<unknown>) => p.then(() => null, (e) => e as GitError);

describe('runGit', () => {
  it('runs argv with the orchestrator env, cwd home, 60 s timeout and 1 MiB output cap', async () => {
    const h = makeHarness({ routes: [{ when: 'status', reply: { stdout: 'hi' } }] });
    const r = await runGit(h.ctx, argv);
    expect(r.stdout).toBe('hi');
    expect(h.rx.calls).toHaveLength(1);
    expect(h.rx.calls[0]!.opts).toEqual({ cwd: '/h', env: h.ctx.orchEnv, timeoutMs: 60000, maxOutputBytes: 1048576 });
  });
  it('honours cwd, timeoutMs and env overrides', async () => {
    const h = makeHarness();
    await runGit(h.ctx, argv, { cwd: '/w', timeoutMs: 5, env: { A: 'b' } });
    expect(h.rx.calls[0]!.opts).toEqual({ cwd: '/w', env: { A: 'b' }, timeoutMs: 5, maxOutputBytes: 1048576 });
  });
  it('throws the classified GitError for a failing exit', async () => {
    const h = makeHarness({ routes: [{ when: 'status', reply: { exitCode: 128, stderr: 'fatal: bad revision x' } }] });
    const e = await catchErr(runGit(h.ctx, argv));
    expect(e).toBeInstanceOf(GitError);
    expect(e!.kind).toBe('ref_missing');
    expect(e!.exitCode).toBe(128);
    expect(e!.argv).toEqual(argv);
    expect(h.rx.calls).toHaveLength(1);
  });
  it('okExit lists extra successful codes; other codes still throw', async () => {
    const h = makeHarness({ routes: [{ when: 'status', reply: { exitCode: 1 } }] });
    expect((await runGit(h.ctx, argv, { okExit: [1] })).exitCode).toBe(1);
    const h2 = makeHarness({ routes: [{ when: 'status', reply: { exitCode: 2, stderr: 'odd' } }] });
    expect((await catchErr(runGit(h2.ctx, argv, { okExit: [1] })))!.kind).toBe('unknown');
  });
  it('okExit "any" returns every result, even a timed-out one, without retrying', async () => {
    const h = makeHarness({ routes: [{ when: 'status', reply: { exitCode: null, timedOut: true } }] });
    const r = await runGit(h.ctx, argv, { okExit: 'any' });
    expect(r.timedOut).toBe(true);
    expect(h.rx.calls).toHaveLength(1);
    expect(h.sleeps).toEqual([]);
  });
  it('retries a retryable failure: one network error then success sleeps 2000 once', async () => {
    const h = makeHarness({ routes: [
      { when: 'status', times: 1, reply: { exitCode: 128, stderr: 'Could not resolve host: github.com' } },
      { when: 'status', reply: { stdout: 'ok' } },
    ] });
    expect((await runGit(h.ctx, argv)).stdout).toBe('ok');
    expect(h.rx.calls).toHaveLength(2);
    expect(h.sleeps).toEqual([2000]);
  });
  it('a timeout is retried 3 times then thrown as retryable timeout', async () => {
    const h = makeHarness({ routes: [{ when: 'status', reply: { exitCode: null, timedOut: true } }] });
    const e = await catchErr(runGit(h.ctx, argv));
    expect(e!.kind).toBe('timeout');
    expect(e!.retryable).toBe(true);
    expect(h.rx.calls).toHaveLength(4);
    expect(h.sleeps).toEqual([2000, 8000, 30000]);
  });
  it('retry:false throws a retryable error at once', async () => {
    const h = makeHarness({ routes: [{ when: 'status', reply: { exitCode: 128, stderr: 'Could not resolve host' } }] });
    const e = await catchErr(runGit(h.ctx, argv, { retry: false }));
    expect(e!.kind).toBe('network');
    expect(h.rx.calls).toHaveLength(1);
    expect(h.sleeps).toEqual([]);
  });
  it('a spawn rejection becomes spawn_failed, not retried', async () => {
    const h = makeHarness({ routes: [{ when: 'status', reply: new Error('ENOENT') }] });
    const e = await catchErr(runGit(h.ctx, argv));
    expect(e).toBeInstanceOf(GitError);
    expect(e!.kind).toBe('spawn_failed');
    expect(e!.retryable).toBe(false);
    expect(h.rx.calls).toHaveLength(1);
  });
  it('lock_busy: a lock older than 60 s is removed before the retry', async () => {
    const h = makeHarness({
      files: { [LOCK]: { data: '', mtimeMs: 1_000_000 - 61_000 } },
      routes: [{ when: 'status', times: 1, reply: { exitCode: 128, stderr: lockMsg } }, { when: 'status', reply: {} }],
    });
    await runGit(h.ctx, argv);
    expect(h.fs.removed).toEqual([LOCK]);
    expect(h.sleeps).toEqual([2000]);
  });
  it('lock_busy: a fresh lock stays, and after 4 attempts the error is thrown retryable', async () => {
    const h = makeHarness({
      files: { [LOCK]: { data: '', mtimeMs: 1_000_000 - 1000 } },
      routes: [{ when: 'status', reply: { exitCode: 128, stderr: lockMsg } }],
    });
    const e = await catchErr(runGit(h.ctx, argv));
    expect(e!.kind).toBe('lock_busy');
    expect(e!.retryable).toBe(true);
    expect(h.fs.removed).toEqual([]);
    expect(h.sleeps).toEqual([2000, 8000, 30000]);
  });
});
