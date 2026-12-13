import { describe, expect, it } from 'vitest';
import { cleanupRun } from '../../src/exec/cleanup-run';
import { resolveRef } from '../../src/exec/resolve-ref';
import { worktreeListArgv } from '../../src/argv/worktree-list-argv';
import { worktreeRemoveArgv } from '../../src/argv/worktree-remove-argv';
import { worktreePruneArgv } from '../../src/argv/worktree-prune-argv';
import { revParseVerifyArgv } from '../../src/argv/rev-parse-verify-argv';
import { makeHarness, M, MW, RUN, SHA_A, TW } from '../helpers/harness';

const LIST = [
  `worktree ${M}`, 'bare', '',
  `worktree ${MW}`, `HEAD ${SHA_A}`, 'branch refs/heads/orch/r-4kx9m2/run', '',
  `worktree ${TW}`, `HEAD ${SHA_A}`, 'branch refs/heads/orch/r-4kx9m2/t3', '',
  'worktree /h/work/r-aaaaaa/merge', `HEAD ${SHA_A}`, 'branch refs/heads/orch/r-aaaaaa/run', '',
].join('\n');

describe('cleanupRun', () => {
  it('removes every listed worktree under the run work dir, then deletes the dir and prunes', async () => {
    const h = makeHarness({ routes: [{ when: 'worktree list', reply: { stdout: LIST } }] });
    await cleanupRun(h.ctx, RUN);
    expect(h.argvs()).toEqual([worktreeListArgv(M), worktreeRemoveArgv(M, MW), worktreeRemoveArgv(M, TW), worktreePruneArgv(M)]);
    expect(h.fs.removed).toEqual(['/h/work/r-4kx9m2']);
  });
  it('ignores a failing worktree remove and still cleans up', async () => {
    const h = makeHarness({ routes: [{ when: 'worktree list', reply: { stdout: LIST } }, { when: 'worktree remove', reply: { exitCode: 128, stderr: 'fatal: gone' } }] });
    await expect(cleanupRun(h.ctx, RUN)).resolves.toBeUndefined();
    expect(h.argvs()).toHaveLength(4);
    expect(h.fs.removed).toEqual(['/h/work/r-4kx9m2']);
  });
  it('with nothing listed for the run it only deletes the dir and prunes', async () => {
    const h = makeHarness({ routes: [{ when: 'worktree list', reply: { stdout: `worktree ${M}\nbare\n` } }] });
    await cleanupRun(h.ctx, RUN);
    expect(h.argvs()).toEqual([worktreeListArgv(M), worktreePruneArgv(M)]);
  });
});

describe('resolveRef', () => {
  it('returns the sha of ref^{commit} in the run mirror', async () => {
    const h = makeHarness({ routes: [{ when: 'rev-parse --verify', reply: { stdout: SHA_A + '\n' } }] });
    expect(await resolveRef(h.ctx, RUN, 'orch/r-4kx9m2/run')).toBe(SHA_A);
    expect(h.argvs()).toEqual([revParseVerifyArgv(M, 'orch/r-4kx9m2/run')]);
  });
  it('an unknown ref throws ref_missing', async () => {
    const h = makeHarness({ routes: [{ when: 'rev-parse --verify', reply: { exitCode: 128, stderr: 'fatal: Needed a single revision' } }] });
    expect((await resolveRef(h.ctx, RUN, 'nope').catch((x) => x)).kind).toBe('ref_missing');
  });
  it('a ref with a space or a leading dash is invalid_input and runs nothing', async () => {
    const h = makeHarness();
    expect((await resolveRef(h.ctx, RUN, 'a b').catch((x) => x)).kind).toBe('invalid_input');
    expect((await resolveRef(h.ctx, RUN, '--all').catch((x) => x)).kind).toBe('invalid_input');
    expect(h.rx.calls).toHaveLength(0);
  });
});
