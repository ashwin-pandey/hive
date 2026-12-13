import { describe, expect, it } from 'vitest';
import { addWorktree } from '../../src/exec/add-worktree';
import { worktreePruneArgv } from '../../src/argv/worktree-prune-argv';
import { branchExistsArgv } from '../../src/argv/branch-exists-argv';
import { revParseVerifyArgv } from '../../src/argv/rev-parse-verify-argv';
import { taskWorktreeNewArgv } from '../../src/argv/task-worktree-new-argv';
import { taskWorktreeExistingArgv } from '../../src/argv/task-worktree-existing-argv';
import { symbolicRefArgv } from '../../src/argv/symbolic-ref-argv';
import { makeHarness, M, SHA_A, TASK, TB, TW } from '../helpers/harness';

const COMMON = 'rev-parse --path-format=absolute --git-common-dir';
const ABSDIR = 'rev-parse --absolute-git-dir';
const GIT = ['git', '-c', 'core.hooksPath=/dev/null', '-c', 'gc.auto=0'];
// The two probe reads are not in the spec argv catalog (D5 lists only --git-common-dir).
const commonDirProbe = (dir: string): string[] => [...GIT, '-C', dir, 'rev-parse', '--path-format=absolute', '--git-common-dir'];
const absDirProbe = (mirror: string): string[] => [...GIT, '-C', mirror, 'rev-parse', '--absolute-git-dir'];
const SYMREF = 'symbolic-ref --short HEAD';
const EXISTS = 'show-ref --verify --quiet';
const verify = { when: 'rev-parse --verify', reply: { stdout: SHA_A + '\n' } };
const symTB = { when: SYMREF, reply: { stdout: TB + '\n' } };

describe('addWorktree', () => {
  it('new branch: prune, branch check, ref check, add -b, verify branch', async () => {
    const h = makeHarness({ routes: [{ when: EXISTS, reply: { exitCode: 1 } }, verify, symTB] });
    expect(await addWorktree(h.ctx, TASK, TB, SHA_A)).toEqual({ path: TW });
    expect(h.argvs()).toEqual([worktreePruneArgv(M), branchExistsArgv(M, TB), revParseVerifyArgv(M, SHA_A), taskWorktreeNewArgv(M, TW, TB, SHA_A), symbolicRefArgv(TW)]);
    expect(h.faults).toEqual(['worktree.afterAdd']);
  });
  it('existing branch: add without -b and without the ref check', async () => {
    const h = makeHarness({ routes: [{ when: EXISTS, reply: {} }, symTB] });
    await addWorktree(h.ctx, TASK, TB, SHA_A);
    expect(h.argvs()).toEqual([worktreePruneArgv(M), branchExistsArgv(M, TB), taskWorktreeExistingArgv(M, TW, TB), symbolicRefArgv(TW)]);
  });
  it('an existing valid worktree on the right branch is returned as is', async () => {
    // Note: the extra probe reads (common-dir, then mirror absolute-git-dir) are not in the spec catalog.
    const h = makeHarness({ files: { [TW]: {} }, routes: [{ when: COMMON, reply: { stdout: M } }, { when: ABSDIR, reply: { stdout: M } }, symTB] });
    expect(await addWorktree(h.ctx, TASK, TB, SHA_A)).toEqual({ path: TW });
    expect(h.argvs()).toEqual([worktreePruneArgv(M), commonDirProbe(TW), absDirProbe(M), symbolicRefArgv(TW)]);
    expect(h.faults).toEqual([]);
  });
  it('an existing valid worktree on another branch throws worktree_branch_mismatch', async () => {
    const h = makeHarness({ files: { [TW]: {} }, routes: [{ when: COMMON, reply: { stdout: M } }, { when: ABSDIR, reply: { stdout: M } }, { when: SYMREF, reply: { stdout: 'orch/r-4kx9m2/t1' } }] });
    const e = await addWorktree(h.ctx, TASK, TB, SHA_A).catch((x) => x);
    expect(e.kind).toBe('worktree_branch_mismatch');
    expect(h.fs.removed).toEqual([]);
  });
  it('an existing directory that is not a worktree is removed, pruned and recreated', async () => {
    // Note: the probe uses --path-format=absolute --git-common-dir, which is not in the spec catalog.
    const h = makeHarness({ files: { [TW]: {} }, routes: [
      { when: COMMON, reply: { exitCode: 128, stderr: 'fatal: not a git repository' } }, { when: EXISTS, reply: { exitCode: 1 } }, verify, symTB] });
    await addWorktree(h.ctx, TASK, TB, SHA_A);
    expect(h.fs.removed).toEqual([TW]);
    expect(h.argvs()).toEqual([worktreePruneArgv(M), commonDirProbe(TW), worktreePruneArgv(M), branchExistsArgv(M, TB),
      revParseVerifyArgv(M, SHA_A), taskWorktreeNewArgv(M, TW, TB, SHA_A), symbolicRefArgv(TW)]);
  });
  it('a fromRef that does not resolve throws ref_missing and adds nothing', async () => {
    const h = makeHarness({ routes: [{ when: EXISTS, reply: { exitCode: 1 } }, { when: 'rev-parse --verify', reply: { exitCode: 128, stderr: 'fatal: Needed a single revision' } }] });
    expect((await addWorktree(h.ctx, TASK, TB, SHA_A).catch((x) => x)).kind).toBe('ref_missing');
    expect(h.argvs().some((a) => a.includes('add'))).toBe(false);
  });
  it('a branch that is not the task branch, a bad task id or a bad fromRef is invalid_input with no commands', async () => {
    const h = makeHarness();
    expect((await addWorktree(h.ctx, TASK, 'orch/r-4kx9m2/t4', SHA_A).catch((x) => x)).kind).toBe('invalid_input');
    expect((await addWorktree(h.ctx, 'x' as never, TB, SHA_A).catch((x) => x)).kind).toBe('invalid_input');
    expect((await addWorktree(h.ctx, TASK, TB, 'main').catch((x) => x)).kind).toBe('invalid_input');
    expect(h.rx.calls).toHaveLength(0);
  });
});
