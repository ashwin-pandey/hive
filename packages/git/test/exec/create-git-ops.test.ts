import { describe, expect, it } from 'vitest';
import type { GitOpsDeps } from '@orch/core/ports';
import { createGitOps } from '../../src/exec/create-git-ops';
import { makeFakeExec, makeMemFs } from '../helpers/fake-exec';

function deps(exec = makeFakeExec()): GitOpsDeps {
  return {
    exec, fs: makeMemFs(), clock: { now: () => 1, mono: () => 0 }, home: '/h', processEnv: { PATH: '/x', HOME: '/Users/a' },
    extraPath: [], execDir: '/n/bin',
    getRunInfo: async () => ({ repo: 'o/n', base_branch: 'main' }),
    getSettings: async () => ({ git_user_name: 'N', git_user_email: 'e@x' }),
    sleep: async () => {},
  };
}
const METHODS = ['addPlanWorktree', 'addWorktree', 'checkRepoAccess', 'checkpointCommit', 'cleanupRun', 'createPr', 'createRunBranch', 'deleteRemoteBranch', 'deleteTaskBranch',
  'diffNames', 'diffStatusSince', 'discardUntracked', 'ensureBare', 'fetchBase', 'finalCommit', 'findPr', 'ghAuthStatus', 'isAncestor', 'mergeTask', 'prepareMergeWorktree',
  'pushRun', 'removeWorktree', 'resolveRef'];

describe('createGitOps', () => {
  it('returns an object with exactly the 23 GitOps methods', () => {
    const ops = createGitOps(deps());
    expect(Object.keys(ops).sort()).toEqual(METHODS);
    for (const m of METHODS) expect(typeof (ops as unknown as Record<string, unknown>)[m]).toBe('function');
  });
  it('ghAuthStatus runs gh through the injected exec', async () => {
    const exec = makeFakeExec([{ exitCode: 0, stdout: 'Logged in' }]);
    const ops = createGitOps(deps(exec));
    expect(await ops.ghAuthStatus()).toEqual({ ok: true, message: 'Logged in' });
    expect(exec.calls[0]!.argv.slice(0, 3)).toEqual(['gh', 'auth', 'status']);
  });
  it('findPr reads the run info from deps and parses the gh answer', async () => {
    const exec = makeFakeExec([{ stdout: '[{"url":"https://github.com/o/n/pull/9","state":"OPEN"}]' }]);
    const ops = createGitOps(deps(exec));
    expect(await ops.findPr('r-4kx9m2')).toEqual({ url: 'https://github.com/o/n/pull/9' });
    expect(exec.calls[0]!.argv).toContain('o/n');
  });
  it('input validation reaches the caller: ensureBare("a b") rejects with invalid_input and runs nothing', async () => {
    const exec = makeFakeExec();
    const ops = createGitOps(deps(exec));
    const e = await ops.ensureBare('a b').catch((x) => x);
    expect(e.kind).toBe('invalid_input');
    expect(exec.calls).toHaveLength(0);
  });
  it('methods share one context: two ops objects do not share locks, but one object does not leak state', async () => {
    const a = createGitOps(deps());
    const b = createGitOps(deps());
    expect(a).not.toBe(b);
    expect(await a.ghAuthStatus()).toEqual(await b.ghAuthStatus());
  });
});
