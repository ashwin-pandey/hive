import { describe, expect, it } from 'vitest';
import { prepareMergeWorktree } from '../../src/exec/prepare-merge-worktree';
import { addPlanWorktree } from '../../src/exec/add-plan-worktree';
import { worktreePruneArgv } from '../../src/argv/worktree-prune-argv';
import { mergeWorktreeAddArgv } from '../../src/argv/merge-worktree-add-argv';
import { planWorktreeAddArgv } from '../../src/argv/plan-worktree-add-argv';
import { gitCommonDirArgv } from '../../src/argv/git-common-dir-argv';
import { symbolicRefArgv } from '../../src/argv/symbolic-ref-argv';
import { makeHarness, M, MW, PW, R, RUN, SHA_A } from '../helpers/harness';

const COMMON = 'rev-parse --git-common-dir';
const SYMREF = 'symbolic-ref --short HEAD';

describe('prepareMergeWorktree', () => {
  it('creates the worktree when the directory is missing: prune then add', async () => {
    const h = makeHarness();
    expect(await prepareMergeWorktree(h.ctx, RUN)).toEqual({ path: MW });
    expect(h.argvs()).toEqual([worktreePruneArgv(M), mergeWorktreeAddArgv(M, MW, R)]);
  });
  it('keeps a valid existing worktree on the run branch (no prune, no add)', async () => {
    const h = makeHarness({ files: { [MW]: {} }, routes: [{ when: COMMON, reply: { stdout: M } }, { when: SYMREF, reply: { stdout: R } }] });
    expect(await prepareMergeWorktree(h.ctx, RUN)).toEqual({ path: MW });
    expect(h.argvs()).toEqual([gitCommonDirArgv(MW), symbolicRefArgv(MW)]);
    expect(h.fs.removed).toEqual([]);
  });
  it('removes and recreates an existing worktree that is on another branch', async () => {
    const h = makeHarness({ files: { [MW]: {} }, routes: [{ when: COMMON, reply: { stdout: M } }, { when: SYMREF, reply: { stdout: 'main' } }] });
    await prepareMergeWorktree(h.ctx, RUN);
    expect(h.argvs()).toEqual([gitCommonDirArgv(MW), symbolicRefArgv(MW), worktreePruneArgv(M), mergeWorktreeAddArgv(M, MW, R)]);
    expect(h.fs.removed).toEqual([MW]);
  });
  it('removes and recreates an existing directory that is not a worktree of the mirror', async () => {
    const h = makeHarness({ files: { [MW]: {} }, routes: [{ when: COMMON, reply: { exitCode: 128, stderr: 'fatal: not a git repository' } }] });
    await prepareMergeWorktree(h.ctx, RUN);
    expect(h.argvs()).toEqual([gitCommonDirArgv(MW), worktreePruneArgv(M), mergeWorktreeAddArgv(M, MW, R)]);
    expect(h.fs.removed).toEqual([MW]);
  });
  it('rejects a bad run id with invalid_input', async () => {
    const h = makeHarness();
    expect((await prepareMergeWorktree(h.ctx, 'bad' as never).catch((x) => x)).kind).toBe('invalid_input');
    expect(h.rx.calls).toHaveLength(0);
  });
});

describe('addPlanWorktree', () => {
  it('creates a detached worktree: prune then add', async () => {
    const h = makeHarness();
    expect(await addPlanWorktree(h.ctx, RUN, SHA_A)).toEqual({ path: PW });
    expect(h.argvs()).toEqual([worktreePruneArgv(M), planWorktreeAddArgv(M, PW, SHA_A)]);
  });
  it('accepts refs/remotes/origin/<base>', async () => {
    const h = makeHarness();
    await addPlanWorktree(h.ctx, RUN, 'refs/remotes/origin/main');
    expect(h.argvs()[1]).toEqual(planWorktreeAddArgv(M, PW, 'refs/remotes/origin/main'));
  });
  it('returns an existing valid worktree after prune and one common-dir check', async () => {
    const h = makeHarness({ files: { [PW]: {} }, routes: [{ when: COMMON, reply: { stdout: M } }] });
    expect(await addPlanWorktree(h.ctx, RUN, SHA_A)).toEqual({ path: PW });
    expect(h.argvs()).toEqual([worktreePruneArgv(M), gitCommonDirArgv(PW)]);
  });
  it('replaces a bad existing directory', async () => {
    const h = makeHarness({ files: { [PW]: {} }, routes: [{ when: COMMON, reply: { exitCode: 128, stderr: 'fatal' } }] });
    await addPlanWorktree(h.ctx, RUN, SHA_A);
    expect(h.argvs()).toEqual([worktreePruneArgv(M), gitCommonDirArgv(PW), planWorktreeAddArgv(M, PW, SHA_A)]);
    expect(h.fs.removed).toEqual([PW]);
  });
  it('rejects an invalid fromRef before running anything', async () => {
    const h = makeHarness();
    expect((await addPlanWorktree(h.ctx, RUN, 'main').catch((x) => x)).kind).toBe('invalid_input');
    expect(h.rx.calls).toHaveLength(0);
  });
});
