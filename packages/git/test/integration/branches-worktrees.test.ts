import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CrashSignal, RUN, RUN_BRANCH, makeRealGit, taskBranch, taskId, type RealGit } from '../helpers/real-git';

let h: RealGit;
beforeEach(async () => { h = await makeRealGit(); });
afterEach(() => { h.cleanup(); });

const ref = (name: string): Promise<string> => h.git(['--git-dir', h.mirror, 'rev-parse', '--verify', `refs/heads/${name}`]);
const hasRef = async (name: string): Promise<boolean> => ref(name).then(() => true, () => false);
const EMPTY_TREE = '4b825dc642cb6eb9a060e54bf8d69288fbee4904';

describe('createRunBranch (item 8)', () => {
  it('creates the run branch at the base sha and a merge worktree on it', async () => {
    const sha = await h.prepare();
    expect(await ref(RUN_BRANCH)).toBe(sha);
    expect(await h.git(['rev-parse', '--abbrev-ref', 'HEAD'], h.mergeWorktree)).toBe(RUN_BRANCH);
  });

  it('crash at runBranch.afterUpdateRef, restart, re-run succeeds', async () => {
    await h.ops.ensureBare('o/n');
    const { sha } = await h.ops.fetchBase('o/n', 'main');
    h.crashAt('runBranch.afterUpdateRef');
    await expect(h.ops.createRunBranch(RUN, sha)).rejects.toBeInstanceOf(CrashSignal);
    h.restart();
    await h.ops.createRunBranch(RUN, sha);
    expect(await ref(RUN_BRANCH)).toBe(sha);
    expect(existsSync(join(h.mergeWorktree, 'a.txt'))).toBe(true);
  });

  it('re-run keeps a branch that is ahead of baseSha; an unrelated baseSha is run_branch_diverged', async () => {
    const sha = await h.prepare();
    await h.git(['-c', 'user.name=T', '-c', 'user.email=t@example.com', 'commit', '--allow-empty', '-m', 'ahead'], h.mergeWorktree);
    const ahead = await ref(RUN_BRANCH);
    expect(ahead).not.toBe(sha);
    await h.ops.createRunBranch(RUN, sha);
    expect(await ref(RUN_BRANCH)).toBe(ahead);
    const unrelated = await h.git(['--git-dir', h.mirror, 'commit-tree', EMPTY_TREE, '-m', 'unrelated']);
    await expect(h.ops.createRunBranch(RUN, unrelated)).rejects.toMatchObject({ kind: 'run_branch_diverged' });
    expect(await ref(RUN_BRANCH)).toBe(ahead);
  });
});

describe('addWorktree (item 9)', () => {
  it('creates branch and directory; running it twice returns the same path', async () => {
    const sha = await h.prepare();
    const p = await h.addTask(1);
    expect(p).toBe(h.worktree(1));
    expect(await ref(taskBranch(1))).toBe(sha);
    expect(await h.git(['rev-parse', '--abbrev-ref', 'HEAD'], p)).toBe(taskBranch(1));
    expect(await h.addTask(1)).toBe(p);
  });

  it('crash at worktree.afterAdd then re-run works', async () => {
    await h.prepare();
    h.crashAt('worktree.afterAdd');
    await expect(h.addTask(2)).rejects.toBeInstanceOf(CrashSignal);
    h.restart();
    const p = await h.addTask(2);
    expect(await h.git(['rev-parse', '--abbrev-ref', 'HEAD'], p)).toBe(taskBranch(2));
  });

  it('a pre-existing empty directory is removed and recreated', async () => {
    await h.prepare();
    mkdirSync(h.worktree(3), { recursive: true });
    const p = await h.addTask(3);
    expect(existsSync(join(p, '.git'))).toBe(true);
    expect(existsSync(join(p, 'a.txt'))).toBe(true);
  });

  it('a worktree on another branch throws worktree_branch_mismatch', async () => {
    await h.prepare();
    await h.git(['--git-dir', h.mirror, 'worktree', 'add', '-b', 'other', h.worktree(4), RUN_BRANCH]);
    await expect(h.ops.addWorktree(taskId(4), taskBranch(4), RUN_BRANCH)).rejects.toMatchObject({ kind: 'worktree_branch_mismatch' });
  });
});

describe('excluded directories (item 10)', () => {
  it('files in .orch/ and .claude/ never appear in git status or in the final commit', async () => {
    await h.prepare();
    const p = await h.addTask(1);
    mkdirSync(join(p, '.orch/out'), { recursive: true });
    mkdirSync(join(p, '.claude'), { recursive: true });
    writeFileSync(join(p, '.orch/out/result.json'), '{}');
    writeFileSync(join(p, '.claude/settings.json'), '{}');
    writeFileSync(join(p, 'src/new.ts'), 'export const n = 1;\n');
    expect(await h.git(['status', '--porcelain'], p)).toBe('?? src/new.ts');
    await h.ops.finalCommit(taskId(1), 'add new', false);
    expect(await h.git(['show', '--name-only', '--pretty=format:', 'HEAD'], p)).toBe('src/new.ts');
  });
});

describe('removeWorktree and deleteTaskBranch (item 37)', () => {
  it('removes the directory, keeps the branch, is repeatable, and tolerates a hand-deleted directory', async () => {
    await h.prepare();
    const p = await h.addTask(1);
    await h.ops.removeWorktree(taskId(1));
    expect(existsSync(p)).toBe(false);
    expect(await hasRef(taskBranch(1))).toBe(true);
    await h.ops.removeWorktree(taskId(1));
    const p2 = await h.addTask(1);
    rmSync(p2, { recursive: true, force: true });
    await h.ops.removeWorktree(taskId(1));
    await h.ops.deleteTaskBranch(taskId(1));
    expect(await hasRef(taskBranch(1))).toBe(false);
    await h.ops.deleteTaskBranch(taskId(1));
  });

  it('crash at removeWorktree.afterRemove then re-run is fine', async () => {
    await h.prepare();
    const p = await h.addTask(2);
    h.crashAt('removeWorktree.afterRemove');
    await expect(h.ops.removeWorktree(taskId(2))).rejects.toBeInstanceOf(CrashSignal);
    h.restart();
    await h.ops.removeWorktree(taskId(2));
    expect(existsSync(p)).toBe(false);
  });
});
