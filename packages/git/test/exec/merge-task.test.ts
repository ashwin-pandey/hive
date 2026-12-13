import { describe, expect, it } from 'vitest';
import { mergeTask } from '../../src/exec/merge-task';
import { revParseVerifyArgv } from '../../src/argv/rev-parse-verify-argv';
import { worktreePruneArgv } from '../../src/argv/worktree-prune-argv';
import { mergeWorktreeAddArgv } from '../../src/argv/merge-worktree-add-argv';
import { revParseHeadArgv } from '../../src/argv/rev-parse-head-argv';
import { isAncestorArgv } from '../../src/argv/is-ancestor-argv';
import { mergeNoFfArgv } from '../../src/argv/merge-no-ff-argv';
import { unmergedAfterMergeArgv } from '../../src/argv/unmerged-after-merge-argv';
import { mergeAbortArgv } from '../../src/argv/merge-abort-argv';
import { resetHardArgv } from '../../src/argv/reset-hard-argv';
import { cleanUntrackedArgv } from '../../src/argv/clean-untracked-argv';
import { makeHarness, ID, M, MW, R, RUN, SHA_A, SHA_B, TB } from '../helpers/harness';
import type { Route } from '../helpers/route-exec';

const J = '/h/runs/r-4kx9m2/merge-journal.json';
const FAST = ['pnpm', 'test'];
const isFast = (a: string[]) => a[0] === 'pnpm';
const head = (...shas: string[]): Route[] => shas.map((s, i) => ({ when: 'rev-parse HEAD', times: i === shas.length - 1 ? undefined : 1, reply: { stdout: s + '\n' } }));
const notAnc: Route = { when: 'merge-base --is-ancestor', reply: { exitCode: 1 } };
const H1 = revParseHeadArgv(MW);
const H7 = cleanUntrackedArgv(MW);
const start = [revParseVerifyArgv(M, 'refs/heads/' + TB), worktreePruneArgv(M), mergeWorktreeAddArgv(M, MW, R)];
const jsonAt = (h: ReturnType<typeof makeHarness>) => (h.fs.state.has(J) ? JSON.parse(h.fs.state.get(J)?.data ?? 'null') : undefined);

describe('mergeTask', () => {
  it('clean path: merge, fast test in the merge worktree, clean, record done journal', async () => {
    const h = makeHarness({ routes: [...head(SHA_A, SHA_B), notAnc] });
    expect(await mergeTask(h.ctx, RUN, TB, FAST)).toEqual({ kind: 'merged', sha: SHA_B });
    expect(h.argvs()).toEqual([...start, H1, isAncestorArgv(M, TB, SHA_A), mergeNoFfArgv(MW, ID, TB), FAST, H7, H1]);
    const fast = h.rx.calls[6]!;
    expect(fast.opts).toEqual({ cwd: MW, env: h.ctx.agentEnv(), timeoutMs: 600000, maxOutputBytes: 1048576 });
    expect(jsonAt(h)).toEqual({ v: 1, phase: 'done', task_branch: TB, pre: SHA_A, sha: SHA_B, finished_at: 1000000 });
    expect(h.faults).toEqual(['merge.afterJournal', 'merge.afterMerge', 'merge.afterTest', 'merge.afterDoneJournal']);
  });
  it('writes the merging journal before the merge', async () => {
    const h = makeHarness({ routes: [...head(SHA_A), notAnc], crashAt: 'merge.afterJournal' });
    await expect(mergeTask(h.ctx, RUN, TB, FAST)).rejects.toThrow('CRASH:merge.afterJournal');
    expect(jsonAt(h)).toEqual({ v: 1, phase: 'merging', task_branch: TB, pre: SHA_A, started_at: 1000000 });
    expect(h.argvs().some((a) => a.includes('merge') && a.includes('--no-ff'))).toBe(false);
  });
  it('a branch that is already an ancestor returns merged at the current tip with no journal and no fast test', async () => {
    const h = makeHarness({ routes: [...head(SHA_A)] });
    expect(await mergeTask(h.ctx, RUN, TB, FAST)).toEqual({ kind: 'merged', sha: SHA_A });
    expect(h.argvs()).toEqual([...start, H1, isAncestorArgv(M, TB, SHA_A)]);
    expect(h.fs.state.has(J)).toBe(false);
  });
  it('conflict: lists unmerged files sorted, aborts, cleans, deletes the journal, runs no fast test', async () => {
    const h = makeHarness({ routes: [...head(SHA_A), notAnc,
      { when: 'merge --no-ff', reply: { exitCode: 1, stderr: 'CONFLICT (content)' } },
      { when: 'diff --name-only --diff-filter=U', reply: { stdout: 'src/x.ts\0a.ts\0' } }] });
    expect(await mergeTask(h.ctx, RUN, TB, FAST)).toEqual({ kind: 'conflict', files: ['a.ts', 'src/x.ts'] });
    expect(h.argvs().slice(5)).toEqual([mergeNoFfArgv(MW, ID, TB), unmergedAfterMergeArgv(MW), mergeAbortArgv(MW), H1, H7]);
    expect(h.fs.state.has(J)).toBe(false);
    expect(h.faults).toEqual(['merge.afterJournal', 'merge.afterMerge']);
  });
  it('conflict where HEAD moved from pre after the abort: reset --hard pre before cleaning', async () => {
    const h = makeHarness({ routes: [...head(SHA_A, SHA_B), notAnc,
      { when: 'merge --no-ff', reply: { exitCode: 1 } },
      { when: 'diff --name-only --diff-filter=U', reply: { stdout: 'a.ts\0' } }] });
    await mergeTask(h.ctx, RUN, TB, FAST);
    expect(h.argvs().slice(6)).toEqual([unmergedAfterMergeArgv(MW), mergeAbortArgv(MW), H1, resetHardArgv(MW, SHA_A), H7]);
  });
  it('a failed merge with no unmerged files rolls back and throws merge_failed', async () => {
    const h = makeHarness({ routes: [...head(SHA_A), notAnc, { when: 'merge --no-ff', reply: { exitCode: 128, stderr: 'fatal: refusing to merge unrelated histories' } }] });
    const e = await mergeTask(h.ctx, RUN, TB, FAST).catch((x) => x);
    expect(e.kind).toBe('merge_failed');
    expect(e.stderrTail).toContain('refusing to merge');
    expect(h.argvs().slice(6)).toEqual([unmergedAfterMergeArgv(MW), mergeAbortArgv(MW), resetHardArgv(MW, SHA_A), H7]);
    expect(h.fs.state.has(J)).toBe(false);
  });
  it('red: resets to pre, cleans, deletes the journal and returns the last 200 output lines', async () => {
    const stdout = Array.from({ length: 300 }, (_, i) => `line${i + 1}`).join('\n') + '\n';
    const h = makeHarness({ routes: [...head(SHA_A), notAnc, { when: isFast, reply: { exitCode: 1, stdout } }] });
    const r = await mergeTask(h.ctx, RUN, TB, FAST);
    expect(r).toEqual({ kind: 'red', output: Array.from({ length: 200 }, (_, i) => `line${i + 101}`).join('\n') });
    expect(h.argvs().slice(6)).toEqual([FAST, resetHardArgv(MW, SHA_A), H7]);
    expect(h.fs.state.has(J)).toBe(false);
    expect(h.faults).toEqual(['merge.afterJournal', 'merge.afterMerge', 'merge.afterTest', 'merge.afterReset']);
  });
  it('a timed-out fast test is red with a timeout line and uses fastTestTimeoutMs', async () => {
    const h = makeHarness({ fastTestTimeoutMs: 1000, routes: [...head(SHA_A), notAnc, { when: isFast, reply: { exitCode: null, timedOut: true, stdout: 'partial\n' } }] });
    const r = await mergeTask(h.ctx, RUN, TB, FAST);
    expect(r).toEqual({ kind: 'red', output: 'partial\n[timed out after 1s]' });
    expect(h.rx.calls[6]!.opts?.timeoutMs).toBe(1000);
  });
  it('a fast test that cannot be spawned rolls back and throws fast_test_spawn_failed', async () => {
    const h = makeHarness({ routes: [...head(SHA_A), notAnc, { when: isFast, reply: new Error('ENOENT') }] });
    const e = await mergeTask(h.ctx, RUN, TB, FAST).catch((x) => x);
    expect(e.kind).toBe('fast_test_spawn_failed');
    expect(h.argvs().slice(6)).toEqual([FAST, resetHardArgv(MW, SHA_A), H7]);
    expect(h.fs.state.has(J)).toBe(false);
  });
  it('a leftover merging journal is recovered before the merge starts', async () => {
    const journal = JSON.stringify({ v: 1, phase: 'merging', task_branch: TB, pre: SHA_A, started_at: 1 });
    const h = makeHarness({ files: { [J]: { data: journal } }, routes: [...head(SHA_A), notAnc] });
    const r = await mergeTask(h.ctx, RUN, TB, FAST);
    expect(r.kind).toBe('merged');
    expect(h.argvs().slice(3, 5)).toEqual([H1, H7]);
  });
  it('rejects bad input before running any command: empty fastTest, wrong branch, other run branch, non-string argv element', async () => {
    const h = makeHarness();
    for (const [branch, fast] of [[TB, []], [R, FAST], ['orch/r-aaaaaa/t1', FAST], ['main', FAST], [TB, ['pnpm', 3 as unknown as string]]] as Array<[string, string[]]>) {
      expect((await mergeTask(h.ctx, RUN, branch, fast).catch((x) => x)).kind).toBe('invalid_input');
    }
    expect(h.rx.calls).toHaveLength(0);
  });
  it('a task branch that does not exist throws ref_missing after one command', async () => {
    const h = makeHarness({ routes: [{ when: 'rev-parse --verify refs/heads/', reply: { exitCode: 128, stderr: 'fatal: Needed a single revision' } }] });
    expect((await mergeTask(h.ctx, RUN, TB, FAST).catch((x) => x)).kind).toBe('ref_missing');
    expect(h.argvs()).toEqual([start[0]]);
  });
});
