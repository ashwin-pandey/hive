import { describe, expect, it } from 'vitest';
import { removeWorktree } from '../../src/exec/remove-worktree';
import { deleteTaskBranch } from '../../src/exec/delete-task-branch';
import { worktreeRemoveArgv } from '../../src/argv/worktree-remove-argv';
import { worktreePruneArgv } from '../../src/argv/worktree-prune-argv';
import { branchExistsArgv } from '../../src/argv/branch-exists-argv';
import { branchDeleteArgv } from '../../src/argv/branch-delete-argv';
import { makeHarness, M, TASK, TB, TW } from '../helpers/harness';

describe('removeWorktree', () => {
  it('removes an existing worktree, fires the fault, then prunes', async () => {
    const h = makeHarness({ files: { [TW]: {} } });
    await removeWorktree(h.ctx, TASK);
    expect(h.argvs()).toEqual([worktreeRemoveArgv(M, TW), worktreePruneArgv(M)]);
    expect(h.faults).toEqual(['removeWorktree.afterRemove']);
  });
  it('falls back to deleting the directory when git cannot remove it', async () => {
    const h = makeHarness({ files: { [TW]: {} }, routes: [{ when: 'worktree remove', reply: { exitCode: 128, stderr: 'fatal: not a working tree' } }] });
    await removeWorktree(h.ctx, TASK);
    expect(h.fs.removed).toEqual([TW]);
    expect(h.argvs()).toEqual([worktreeRemoveArgv(M, TW), worktreePruneArgv(M)]);
  });
  it('a missing directory only prunes (still fires the fault)', async () => {
    const h = makeHarness();
    await removeWorktree(h.ctx, TASK);
    expect(h.argvs()).toEqual([worktreePruneArgv(M)]);
    expect(h.faults).toEqual(['removeWorktree.afterRemove']);
  });
  it('a crash after the removal rejects and a repeat succeeds', async () => {
    const h = makeHarness({ files: { [TW]: {} }, crashAt: 'removeWorktree.afterRemove' });
    await expect(removeWorktree(h.ctx, TASK)).rejects.toThrow('CRASH:removeWorktree.afterRemove');
    await expect(removeWorktree(h.ctx, TASK)).resolves.toBeUndefined();
  });
  it('rejects a bad task id', async () => {
    const h = makeHarness();
    expect((await removeWorktree(h.ctx, 'x' as never).catch((x) => x)).kind).toBe('invalid_input');
  });
});

describe('deleteTaskBranch', () => {
  it('a missing branch is done after one check', async () => {
    const h = makeHarness({ routes: [{ when: 'show-ref', reply: { exitCode: 1 } }] });
    await deleteTaskBranch(h.ctx, TASK);
    expect(h.argvs()).toEqual([branchExistsArgv(M, TB)]);
  });
  it('an existing branch is deleted with branch -D', async () => {
    const h = makeHarness();
    await deleteTaskBranch(h.ctx, TASK);
    expect(h.argvs()).toEqual([branchExistsArgv(M, TB), branchDeleteArgv(M, TB)]);
  });
});
