import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CrashSignal, RUN, RUN_BRANCH, makeRealGit, taskBranch, taskId, type RealGit } from '../helpers/real-git';

let h: RealGit;
let counter: string;
beforeEach(async () => { h = await makeRealGit(); await h.prepare(); counter = join(h.base, 'count.txt'); });
afterEach(() => { h.cleanup(); });

const tip = (): Promise<string> => h.git(['rev-parse', RUN_BRANCH], h.mergeWorktree);
const journalFile = (): string => join(h.home, 'runs', RUN, 'merge-journal.json');
const journal = (): { phase: string } => JSON.parse(readFileSync(journalFile(), 'utf8'));
const ran = (): number => { try { return readFileSync(counter, 'utf8').trim().split('\n').length; } catch { return 0; } };
const COUNT_OK = (): string[] => ['sh', '-c', 'echo x >> "$0"; exit 0', counter];
async function task(n: number): Promise<void> {
  const p = await h.addTask(n);
  writeFileSync(join(p, `t${n}.txt`), `${n}\n`);
  await h.ops.finalCommit(taskId(n), `task ${n}`, false);
}
const firstParent = (rev: string): Promise<string> => h.git(['rev-parse', `${rev}^1`], h.mergeWorktree);

describe('mergeTask crash recovery (items 24 to 26)', () => {
  it('24a: crash after the journal (nothing merged): restart merges normally', async () => {
    await task(1);
    h.crashAt('merge.afterJournal');
    await expect(h.ops.mergeTask(RUN, taskBranch(1), COUNT_OK())).rejects.toBeInstanceOf(CrashSignal);
    expect(journal().phase).toBe('merging');
    h.restart();
    expect((await h.ops.mergeTask(RUN, taskBranch(1), COUNT_OK())).kind).toBe('merged');
    expect(ran()).toBe(1);
  });

  it('24b: crash after the merge commit (test not run): restart rolls back to pre, then redoes the merge and the test', async () => {
    await task(1);
    const pre = await tip();
    h.crashAt('merge.afterMerge');
    await expect(h.ops.mergeTask(RUN, taskBranch(1), COUNT_OK())).rejects.toBeInstanceOf(CrashSignal);
    expect(await tip()).not.toBe(pre);
    expect(ran()).toBe(0);
    h.restart();
    const r = await h.ops.mergeTask(RUN, taskBranch(1), COUNT_OK());
    expect(r.kind).toBe('merged');
    expect(ran()).toBe(1);
    expect(await firstParent(RUN_BRANCH)).toBe(pre);
  });

  it('25a: crash after a green test that was not recorded: restart redoes merge and test', async () => {
    await task(1);
    const pre = await tip();
    h.crashAt('merge.afterTest');
    await expect(h.ops.mergeTask(RUN, taskBranch(1), COUNT_OK())).rejects.toBeInstanceOf(CrashSignal);
    expect(ran()).toBe(1);
    h.restart();
    expect((await h.ops.mergeTask(RUN, taskBranch(1), COUNT_OK())).kind).toBe('merged');
    expect(ran()).toBe(2);
    expect(await firstParent(RUN_BRANCH)).toBe(pre);
  });

  it('25b: crash after the red reset: restart is clean at pre and a retry works', async () => {
    await task(1);
    const pre = await tip();
    h.crashAt('merge.afterReset');
    await expect(h.ops.mergeTask(RUN, taskBranch(1), ['sh', '-c', 'exit 1'])).rejects.toBeInstanceOf(CrashSignal);
    h.restart();
    expect(await h.git(['status', '--porcelain'], h.mergeWorktree)).toBe('');
    expect((await h.ops.mergeTask(RUN, taskBranch(1), COUNT_OK())).kind).toBe('merged');
    expect(await firstParent(RUN_BRANCH)).toBe(pre);
  });

  it('26: crash after the done journal: same branch is merged via the ancestor shortcut; another task never rolls the earlier merge back', async () => {
    await task(1);
    await task(2);
    h.crashAt('merge.afterDoneJournal');
    await expect(h.ops.mergeTask(RUN, taskBranch(1), COUNT_OK())).rejects.toBeInstanceOf(CrashSignal);
    expect(journal().phase).toBe('done');
    const merged = await tip();
    h.restart();
    expect(await h.ops.mergeTask(RUN, taskBranch(1), COUNT_OK())).toEqual({ kind: 'merged', sha: merged });
    expect(ran()).toBe(1);
    h.restart();
    writeFileSync(journalFile(), JSON.stringify({ v: 1, phase: 'done', task_branch: taskBranch(1), pre: merged, sha: merged, finished_at: 1 }));
    expect((await h.ops.mergeTask(RUN, taskBranch(2), COUNT_OK())).kind).toBe('merged');
    expect((await h.gitTry(['merge-base', '--is-ancestor', merged, RUN_BRANCH], h.mergeWorktree)).code).toBe(0);
  });
});

describe('journal consistency (item 28)', () => {
  it('a merging journal whose pre is not an ancestor of the run tip is journal_inconsistent', async () => {
    await task(1);
    const unrelated = await h.git(['--git-dir', h.mirror, 'commit-tree', '4b825dc642cb6eb9a060e54bf8d69288fbee4904', '-m', 'unrelated']);
    mkdirSync(join(h.home, 'runs', RUN), { recursive: true });
    writeFileSync(journalFile(), JSON.stringify({ v: 1, phase: 'merging', task_branch: taskBranch(1), pre: unrelated, started_at: 1 }));
    await expect(h.ops.mergeTask(RUN, taskBranch(1), COUNT_OK())).rejects.toMatchObject({ kind: 'journal_inconsistent' });
    expect(ran()).toBe(0);
  });
});
