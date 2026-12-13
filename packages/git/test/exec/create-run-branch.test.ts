import { describe, expect, it } from 'vitest';
import { createRunBranch } from '../../src/exec/create-run-branch';
import { shaExistsArgv } from '../../src/argv/sha-exists-argv';
import { runBranchLookupArgv } from '../../src/argv/run-branch-lookup-argv';
import { createRunBranchArgv } from '../../src/argv/create-run-branch-argv';
import { isAncestorArgv } from '../../src/argv/is-ancestor-argv';
import { worktreePruneArgv } from '../../src/argv/worktree-prune-argv';
import { mergeWorktreeAddArgv } from '../../src/argv/merge-worktree-add-argv';
import { makeHarness, M, MW, R, RUN, SHA_A, SHA_B } from '../helpers/harness';

const LOOKUP = 'rev-parse --verify --quiet';
const tail = [worktreePruneArgv(M), mergeWorktreeAddArgv(M, MW, R)];

describe('createRunBranch', () => {
  it('creates a missing branch at baseSha, then the merge worktree', async () => {
    const h = makeHarness({ routes: [{ when: LOOKUP, reply: { exitCode: 1 } }] });
    await createRunBranch(h.ctx, RUN, SHA_A);
    expect(h.argvs()).toEqual([shaExistsArgv(M, SHA_A), runBranchLookupArgv(M, R), createRunBranchArgv(M, R, SHA_A), ...tail]);
    expect(h.faults).toEqual(['runBranch.afterUpdateRef']);
  });
  it('keeps a branch that already points at baseSha', async () => {
    const h = makeHarness({ routes: [{ when: LOOKUP, reply: { stdout: SHA_A + '\n' } }] });
    await createRunBranch(h.ctx, RUN, SHA_A);
    expect(h.argvs()).toEqual([shaExistsArgv(M, SHA_A), runBranchLookupArgv(M, R), ...tail]);
  });
  it('keeps a branch that is ahead of baseSha (resumed run)', async () => {
    const h = makeHarness({ routes: [{ when: LOOKUP, reply: { stdout: SHA_B + '\n' } }] });
    await createRunBranch(h.ctx, RUN, SHA_A);
    expect(h.argvs()).toEqual([shaExistsArgv(M, SHA_A), runBranchLookupArgv(M, R), isAncestorArgv(M, SHA_A, SHA_B), ...tail]);
  });
  it('throws run_branch_diverged when the tip is unrelated, and creates no worktree', async () => {
    const h = makeHarness({ routes: [{ when: LOOKUP, reply: { stdout: SHA_B + '\n' } }, { when: 'merge-base --is-ancestor', reply: { exitCode: 1 } }] });
    const e = await createRunBranch(h.ctx, RUN, SHA_A).catch((x) => x);
    expect(e.kind).toBe('run_branch_diverged');
    expect(h.argvs()).toHaveLength(3);
  });
  it('a crash after update-ref rejects; a second call finds the branch and succeeds', async () => {
    const h = makeHarness({ crashAt: 'runBranch.afterUpdateRef', routes: [
      { when: LOOKUP, times: 1, reply: { exitCode: 1 } },
      { when: LOOKUP, reply: { stdout: SHA_A + '\n' } },
    ] });
    await expect(createRunBranch(h.ctx, RUN, SHA_A)).rejects.toThrow('CRASH:runBranch.afterUpdateRef');
    await expect(createRunBranch(h.ctx, RUN, SHA_A)).resolves.toBeUndefined();
    const created = h.argvs().filter((a) => a.includes('update-ref'));
    expect(created).toHaveLength(1);
  });
  it('rejects a baseSha that is not 40 hex, running nothing', async () => {
    const h = makeHarness();
    expect((await createRunBranch(h.ctx, RUN, 'main').catch((x) => x)).kind).toBe('invalid_input');
    expect(h.rx.calls).toHaveLength(0);
  });
  it('a baseSha missing from the mirror throws ref_missing', async () => {
    const h = makeHarness({ routes: [{ when: 'cat-file -e', reply: { exitCode: 128, stderr: 'fatal: Not a valid object name aaaa' } }] });
    expect((await createRunBranch(h.ctx, RUN, SHA_A).catch((x) => x)).kind).toBe('ref_missing');
    expect(h.argvs()).toEqual([shaExistsArgv(M, SHA_A)]);
  });
});
