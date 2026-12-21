import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CrashSignal, RUN_BRANCH, makeRealGit, taskBranch, taskId, type RealGit } from '../helpers/real-git';

let h: RealGit;
let p1: string;
beforeEach(async () => { h = await makeRealGit(); await h.prepare(); p1 = await h.addTask(1); });
afterEach(() => { h.cleanup(); });

const T1 = taskId(1);
const commitsAhead = (): Promise<string> => h.git(['rev-list', '--count', `${RUN_BRANCH}..HEAD`], p1);
const head = (): Promise<string> => h.git(['rev-parse', 'HEAD'], p1);
const FAST_OK = ['sh', '-c', 'exit 0'];

describe('finalCommit and diffNames (items 11 to 14, 16, 18)', () => {
  it('11: commits modify, add, delete and rename once; diffNames lists a rename as two paths, sorted', async () => {
    writeFileSync(join(p1, 'a.txt'), 'changed\n');
    writeFileSync(join(p1, 'n.txt'), 'new\n');
    rmSync(join(p1, 'package.json'));
    renameSync(join(p1, 'src/x.ts'), join(p1, 'src/z.ts'));
    const r = await h.ops.finalCommit(T1, 'work', false);
    expect(r.empty).toBe(false);
    expect(r.sha).toBe(await head());
    expect(await commitsAhead()).toBe('1');
    expect(await h.ops.diffNames(T1)).toEqual(['a.txt', 'n.txt', 'package.json', 'src/x.ts', 'src/z.ts']);
  });

  it('QA-added test files are not part of the builder diff, so a later builder attempt is not blamed for them', async () => {
    writeFileSync(join(p1, 'built.txt'), 'builder\n');
    await h.ops.finalCommit(T1, 't1: build', false);
    mkdirSync(join(p1, 'tests'), { recursive: true });
    writeFileSync(join(p1, 'tests/qa-probe.test.ts'), 'probe\n');
    await h.ops.finalCommit(T1, 'qa: add tests for t1', true);
    expect(await h.ops.diffNames(T1)).toEqual(['built.txt']);
    writeFileSync(join(p1, 'built.txt'), 'builder 2\n');
    writeFileSync(join(p1, 'tests/qa-probe.test.ts'), 'fixed by builder\n');
    await h.ops.finalCommit(T1, 't1: fix', false);
    expect(await h.ops.diffNames(T1)).toEqual(['built.txt']);
  });

  it('discardUntracked deletes unlisted untracked files only, then a commit holds just the kept ones', async () => {
    writeFileSync(join(p1, 'a.txt'), 'tracked change\n');
    await h.ops.finalCommit(T1, 't1: build', false);
    mkdirSync(join(p1, 'tests'), { recursive: true });
    writeFileSync(join(p1, 'tests/keep.test.ts'), 'keep\n');
    writeFileSync(join(p1, 'tests/probe.test.ts'), 'probe\n');
    expect(await h.ops.discardUntracked(T1, ['tests/keep.test.ts'])).toEqual(['tests/probe.test.ts']);
    expect(existsSync(join(p1, 'tests/probe.test.ts'))).toBe(false);
    expect(readFileSync(join(p1, 'a.txt'), 'utf8')).toBe('tracked change\n');
    await h.ops.finalCommit(T1, 'qa: add tests for t1', true);
    expect(await h.ops.diffNames(T1)).toEqual(['a.txt']);
    expect((await h.git(['show', '--name-only', '--format=', 'HEAD'], p1)).split('\n').filter(Boolean)).toEqual(['tests/keep.test.ts']);
  });

  it('12: no changes and allowEmpty=false makes no commit; diffNames is []', async () => {
    const r = await h.ops.finalCommit(T1, 'nothing', false);
    expect(r.empty).toBe(true);
    expect(await commitsAhead()).toBe('0');
    expect(await h.ops.diffNames(T1)).toEqual([]);
  });

  it('13: allowEmpty=true makes one empty commit exactly once; the later merge is a merge commit', async () => {
    const a = await h.ops.finalCommit(T1, 'empty ok', true);
    expect(a.empty).toBe(true);
    expect(await commitsAhead()).toBe('1');
    const b = await h.ops.finalCommit(T1, 'empty ok', true);
    expect(b.sha).toBe(a.sha);
    expect(await commitsAhead()).toBe('1');
    const m = await h.ops.mergeTask('r-4kx9m2', taskBranch(1), FAST_OK);
    expect(m.kind).toBe('merged');
    expect((await h.git(['rev-list', '--parents', '-n', '1', RUN_BRANCH], h.mergeWorktree)).split(' ')).toHaveLength(3);
  });

  it('14: crash after add, then re-run commits; crash after commit, then re-run returns the same sha', async () => {
    writeFileSync(join(p1, 'c1.txt'), '1\n');
    h.crashAt('finalCommit.afterAdd');
    await expect(h.ops.finalCommit(T1, 'c1', false)).rejects.toBeInstanceOf(CrashSignal);
    h.restart();
    const a = await h.ops.finalCommit(T1, 'c1', false);
    expect(a.empty).toBe(false);
    expect(await commitsAhead()).toBe('1');
    writeFileSync(join(p1, 'c2.txt'), '2\n');
    h.crashAt('finalCommit.afterCommit');
    await expect(h.ops.finalCommit(T1, 'c2', false)).rejects.toBeInstanceOf(CrashSignal);
    const tip = await head();
    h.restart();
    const b = await h.ops.finalCommit(T1, 'c2', false);
    expect(b).toEqual({ sha: tip, empty: false });
    expect(await commitsAhead()).toBe('2');
  });

  it('16: author and committer equal the settings values, the message is the argument, no Co-Authored-By', async () => {
    writeFileSync(join(p1, 'f.txt'), 'f\n');
    await h.ops.finalCommit(T1, 'add feature', false);
    const out = (await h.git(['log', '-1', '--format=%an%n%ae%n%cn%n%ce%n%B'], p1)).split('\n');
    expect(out.slice(0, 5)).toEqual(['Orch Bot', 'orch@example.com', 'Orch Bot', 'orch@example.com', 'add feature']);
    expect(out.join('\n')).not.toMatch(/Co-Authored-By/i);
  });

  it('18: diffNames on a dirty tree throws dirty_worktree', async () => {
    writeFileSync(join(p1, 'dirty.txt'), 'x\n');
    await expect(h.ops.diffNames(T1)).rejects.toMatchObject({ kind: 'dirty_worktree' });
  });
});

describe('hooks (item 15)', () => {
  it('a pre-commit hook that exits 1 never runs and finalCommit still succeeds', async () => {
    mkdirSync(join(p1, '.githooks'), { recursive: true });
    writeFileSync(join(p1, '.githooks/pre-commit'), '#!/bin/sh\necho ran > "$(dirname "$0")/../hook-ran.txt"\nexit 1\n');
    chmodSync(join(p1, '.githooks/pre-commit'), 0o755);
    await h.git(['config', 'core.hooksPath', '.githooks'], p1);
    writeFileSync(join(p1, 'g.txt'), 'g\n');
    const r = await h.ops.finalCommit(T1, 'with hook', false);
    expect(r.empty).toBe(false);
    expect(existsSync(join(p1, 'hook-ran.txt'))).toBe(false);
  });
});

describe('checkpointCommit (item 17)', () => {
  it('dirty tree: commits "checkpoint: limit hit" and returns the sha; clean tree: {sha:null}', async () => {
    writeFileSync(join(p1, 'wip.txt'), 'wip\n');
    const r = await h.ops.checkpointCommit(T1);
    expect(r.sha).toBe(await head());
    expect(await h.git(['log', '-1', '--format=%s'], p1)).toBe('checkpoint: limit hit');
    expect(await h.ops.checkpointCommit(T1)).toEqual({ sha: null });
  });

  it('a conflicted merge in progress: {sha:null} and the files are untouched', async () => {
    writeFileSync(join(p1, 'a.txt'), 'task side\n');
    await h.ops.finalCommit(T1, 'task edit', false);
    writeFileSync(join(h.mergeWorktree, 'a.txt'), 'run side\n');
    await h.commit(h.mergeWorktree, 'run edit');
    const m = await h.gitTry(['merge', RUN_BRANCH], p1);
    expect(m.code).toBe(1);
    const before = readFileSync(join(p1, 'a.txt'), 'utf8');
    expect(before).toContain('<<<<<<<');
    expect(await h.ops.checkpointCommit(T1)).toEqual({ sha: null });
    expect(readFileSync(join(p1, 'a.txt'), 'utf8')).toBe(before);
    expect((await h.gitTry(['rev-parse', '-q', '--verify', 'MERGE_HEAD'], p1)).code).toBe(0);
  });

  it('crash at checkpoint.afterAdd, then re-run commits', async () => {
    writeFileSync(join(p1, 'wip2.txt'), 'w\n');
    h.crashAt('checkpoint.afterAdd');
    await expect(h.ops.checkpointCommit(T1)).rejects.toBeInstanceOf(CrashSignal);
    h.restart();
    const r = await h.ops.checkpointCommit(T1);
    expect(r.sha).toBe(await head());
  });
});
