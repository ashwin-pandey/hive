import { describe, expect, it } from 'vitest';
import { probeWorktree } from '../../src/exec/probe-worktree';
import { verifyRef } from '../../src/exec/verify-ref';
import { gitCommonDirArgv } from '../../src/argv/git-common-dir-argv';
import { symbolicRefArgv } from '../../src/argv/symbolic-ref-argv';
import { revParseVerifyArgv } from '../../src/argv/rev-parse-verify-argv';
import { GitError } from '../../src/git-error';
import { makeHarness, M, MW, R, SHA_A } from '../helpers/harness';

const COMMON = 'rev-parse --git-common-dir';
const SYMREF = 'symbolic-ref --short HEAD';

describe('probeWorktree', () => {
  it('valid worktree on a branch: runs D5 then D4', async () => {
    const h = makeHarness({ routes: [{ when: COMMON, reply: { stdout: M + '\n' } }, { when: SYMREF, reply: { stdout: R + '\n' } }] });
    expect(await probeWorktree(h.ctx, M, MW, true)).toEqual({ valid: true, branch: R });
    expect(h.argvs()).toEqual([gitCommonDirArgv(MW), symbolicRefArgv(MW)]);
  });
  it('accepts a common dir with a trailing slash', async () => {
    const h = makeHarness({ routes: [{ when: COMMON, reply: { stdout: M + '/\n' } }, { when: SYMREF, reply: { stdout: R } }] });
    expect((await probeWorktree(h.ctx, M, MW, true)).valid).toBe(true);
  });
  it('a common dir that is not the mirror is invalid and D4 is not run', async () => {
    const h = makeHarness({ routes: [{ when: COMMON, reply: { stdout: '/other/.git\n' } }] });
    expect(await probeWorktree(h.ctx, M, MW, true)).toEqual({ valid: false, branch: null });
    expect(h.argvs()).toEqual([gitCommonDirArgv(MW)]);
  });
  it('a failing D5 is invalid, not an error', async () => {
    const h = makeHarness({ routes: [{ when: COMMON, reply: { exitCode: 128, stderr: 'fatal: not a git repository' } }] });
    expect(await probeWorktree(h.ctx, M, MW, true)).toEqual({ valid: false, branch: null });
  });
  it('a failing D4 (detached head) gives valid with branch null', async () => {
    const h = makeHarness({ routes: [{ when: COMMON, reply: { stdout: M } }, { when: SYMREF, reply: { exitCode: 128, stderr: 'fatal: ref HEAD is not a symbolic ref' } }] });
    expect(await probeWorktree(h.ctx, M, MW, true)).toEqual({ valid: true, branch: null });
  });
  it('checkBranch false runs only D5', async () => {
    const h = makeHarness({ routes: [{ when: COMMON, reply: { stdout: M } }] });
    expect(await probeWorktree(h.ctx, M, MW, false)).toEqual({ valid: true, branch: null });
    expect(h.argvs()).toEqual([gitCommonDirArgv(MW)]);
  });
});

describe('verifyRef', () => {
  it('returns the trimmed sha', async () => {
    const h = makeHarness({ routes: [{ when: 'rev-parse --verify', reply: { stdout: SHA_A + '\n' } }] });
    expect(await verifyRef(h.ctx, M, 'main')).toBe(SHA_A);
    expect(h.argvs()).toEqual([revParseVerifyArgv(M, 'main')]);
  });
  it('any non-retryable failure becomes ref_missing', async () => {
    for (const stderr of ['fatal: Needed a single revision', 'fatal: weird failure']) {
      const h = makeHarness({ routes: [{ when: 'rev-parse --verify', reply: { exitCode: 128, stderr } }] });
      const e = await verifyRef(h.ctx, M, 'nope').catch((x) => x);
      expect(e).toBeInstanceOf(GitError);
      expect(e.kind).toBe('ref_missing');
    }
  });
  it('a retryable failure keeps its kind (network after 4 attempts)', async () => {
    const h = makeHarness({ routes: [{ when: 'rev-parse --verify', reply: { exitCode: 128, stderr: 'Could not resolve host' } }] });
    const e = await verifyRef(h.ctx, M, 'main').catch((x) => x);
    expect(e.kind).toBe('network');
    expect(h.rx.calls).toHaveLength(4);
  });
});
