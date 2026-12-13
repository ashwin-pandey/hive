import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { existsSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { RUN, RUN_BRANCH, makeRealGit, taskBranch, taskId, type RealGit } from '../helpers/real-git';

let h: RealGit;
beforeEach(async () => { h = await makeRealGit(); await h.prepare(); });
afterEach(() => { h.cleanup(); });

const tip = (): Promise<string> => h.git(['rev-parse', RUN_BRANCH], h.mergeWorktree);
const journal = (): { phase: string; sha?: string } => JSON.parse(readFileSync(join(h.home, 'runs', RUN, 'merge-journal.json'), 'utf8'));
const OK = ['sh', '-c', 'exit 0'];
/** Builds task n: a worktree with one committed change. */
async function task(n: number, file: string, content: string): Promise<string> {
  const p = await h.addTask(n);
  writeFileSync(join(p, file), content);
  await h.ops.finalCommit(taskId(n), `task ${n}`, false);
  return p;
}

describe('mergeTask clean path (item 19)', () => {
  it('makes a two-parent merge commit, runs the fast test in the merge worktree, journal ends done', async () => {
    await task(1, 't1.txt', 'one\n');
    const marker = join(h.base, 'cwd.txt');
    const r = await h.ops.mergeTask(RUN, taskBranch(1), ['sh', '-c', 'pwd > "$0"; exit 0', marker]);
    expect(r.kind).toBe('merged');
    if (r.kind !== 'merged') return;
    expect(r.sha).toBe(await tip());
    expect((await h.git(['rev-list', '--parents', '-n', '1', RUN_BRANCH], h.mergeWorktree)).split(' ')).toHaveLength(3);
    expect(readFileSync(marker, 'utf8').trim()).toBe(realpathSync(h.mergeWorktree));
    expect(journal()).toMatchObject({ phase: 'done', sha: r.sha });
  });
});

describe('mergeTask conflict and resolution (items 20, 21)', () => {
  it('20: a conflict leaves the merge worktree exactly at pre, clean, with no MERGE_HEAD', async () => {
    await task(1, 'src/x.ts', 'export const x = 2;\n');
    await task(2, 'src/x.ts', 'export const x = 3;\n');
    expect((await h.ops.mergeTask(RUN, taskBranch(1), OK)).kind).toBe('merged');
    const pre = await tip();
    const r = await h.ops.mergeTask(RUN, taskBranch(2), OK);
    expect(r).toEqual({ kind: 'conflict', files: ['src/x.ts'] });
    expect(await tip()).toBe(pre);
    expect(await h.git(['rev-parse', 'HEAD'], h.mergeWorktree)).toBe(pre);
    expect(await h.git(['status', '--porcelain'], h.mergeWorktree)).toBe('');
    expect((await h.gitTry(['rev-parse', '-q', '--verify', 'MERGE_HEAD'], h.mergeWorktree)).code).not.toBe(0);
  });

  it('21: resolving in the task worktree: markers block finalCommit, a clean file makes a two-parent commit, then mergeTask merges', async () => {
    await task(1, 'src/x.ts', 'export const x = 2;\n');
    const p2 = await task(2, 'src/x.ts', 'export const x = 3;\n');
    await h.ops.mergeTask(RUN, taskBranch(1), OK);
    expect((await h.ops.mergeTask(RUN, taskBranch(2), OK)).kind).toBe('conflict');
    expect((await h.gitTry(['merge', RUN_BRANCH], p2)).code).toBe(1);
    await expect(h.ops.finalCommit(taskId(2), 'resolve', false)).rejects.toMatchObject({ kind: 'unresolved_conflict' });
    writeFileSync(join(p2, 'src/x.ts'), 'export const x = 4;\n');
    const c = await h.ops.finalCommit(taskId(2), 'resolve', false);
    expect(c.empty).toBe(false);
    expect((await h.git(['rev-list', '--parents', '-n', '1', 'HEAD'], p2)).split(' ')).toHaveLength(3);
    expect(await h.ops.diffNames(taskId(2))).toEqual(['src/x.ts']);
    expect((await h.ops.mergeTask(RUN, taskBranch(2), OK)).kind).toBe('merged');
  });
});

describe('mergeTask red and timeout (items 22, 23)', () => {
  it('22: a red fast test returns the last 200 lines, restores the run tip and removes files the test created', async () => {
    await task(1, 't1.txt', 'one\n');
    const pre = await tip();
    const script = 'i=1; while [ $i -le 300 ]; do echo line$i; i=$((i+1)); done; touch made-by-test.txt; exit 1';
    const r = await h.ops.mergeTask(RUN, taskBranch(1), ['sh', '-c', script]);
    expect(r.kind).toBe('red');
    if (r.kind !== 'red') return;
    const lines = r.output.trim().split('\n');
    expect(lines).toHaveLength(200);
    expect(lines[0]).toBe('line101');
    expect(lines[199]).toBe('line300');
    expect(await tip()).toBe(pre);
    expect(existsSync(join(h.mergeWorktree, 'made-by-test.txt'))).toBe(false);
    expect(await h.git(['status', '--porcelain'], h.mergeWorktree)).toBe('');
  });

  it('23: a fast test over the timeout is red with a timed-out line and its process group is dead', async () => {
    h.cleanup();
    h = await makeRealGit({ fastTestTimeoutMs: 1000 });
    await h.prepare();
    await task(1, 't1.txt', 'one\n');
    const pidFile = join(h.base, 'pid.txt');
    const r = await h.ops.mergeTask(RUN, taskBranch(1), ['sh', '-c', 'echo $$ > "$0"; sleep 5', pidFile]);
    expect(r.kind).toBe('red');
    if (r.kind !== 'red') return;
    expect(r.output.trimEnd().endsWith('[timed out after 1s]')).toBe(true);
    const pid = Number(readFileSync(pidFile, 'utf8').trim());
    let alive = true;
    for (let i = 0; i < 50 && alive; i++) {
      try { process.kill(pid, 0); await new Promise((res) => setTimeout(res, 50)); } catch { alive = false; }
    }
    expect(alive).toBe(false);
  });
});

describe('mergeTask shortcuts and input checks (items 27, 29)', () => {
  it('27: a branch that is already an ancestor of the run tip is merged without running the fast test', async () => {
    await task(1, 't1.txt', 'one\n');
    const counter = join(h.base, 'count.txt');
    const ft = ['sh', '-c', 'echo x >> "$0"; exit 0', counter];
    const a = await h.ops.mergeTask(RUN, taskBranch(1), ft);
    const b = await h.ops.mergeTask(RUN, taskBranch(1), ft);
    expect(b).toEqual(a);
    expect(readFileSync(counter, 'utf8').trim().split('\n')).toHaveLength(1);
  });

  it('29: an empty fastTest is invalid_input and nothing changes', async () => {
    await task(1, 't1.txt', 'one\n');
    const pre = await tip();
    await expect(h.ops.mergeTask(RUN, taskBranch(1), [])).rejects.toMatchObject({ kind: 'invalid_input' });
    expect(await tip()).toBe(pre);
    expect(existsSync(join(h.home, 'runs', RUN, 'merge-journal.json'))).toBe(false);
  });
});
