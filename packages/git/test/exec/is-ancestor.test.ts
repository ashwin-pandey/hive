import { describe, expect, it } from 'vitest';
import { isAncestor } from '../../src/exec/is-ancestor';
import { isAncestorArgv } from '../../src/argv/is-ancestor-argv';
import { makeHarness, M, R, RUN, SHA_A, SHA_B } from '../helpers/harness';

const ANC = 'merge-base --is-ancestor';

describe('isAncestor', () => {
  it('exit 0 is true; the run is located from an orch ref name', async () => {
    const h = makeHarness();
    expect(await isAncestor(h.ctx, SHA_A, R)).toBe(true);
    expect(h.argvs()).toEqual([isAncestorArgv(M, SHA_A, R)]);
  });
  it('exit 1 is false', async () => {
    const h = makeHarness({ routes: [{ when: ANC, reply: { exitCode: 1 } }] });
    expect(await isAncestor(h.ctx, SHA_A, R)).toBe(false);
  });
  it('locates the run from a refs/heads/orch/... name in the first argument', async () => {
    const h = makeHarness();
    await isAncestor(h.ctx, 'refs/heads/orch/r-4kx9m2/t3', SHA_B);
    expect(h.argvs()).toEqual([isAncestorArgv(M, 'refs/heads/orch/r-4kx9m2/t3', SHA_B)]);
  });
  it('two shas need a runId; without it the call is invalid_input and runs nothing', async () => {
    const h = makeHarness();
    expect((await isAncestor(h.ctx, SHA_A, SHA_B).catch((x) => x)).kind).toBe('invalid_input');
    expect(h.rx.calls).toHaveLength(0);
    expect(await isAncestor(h.ctx, SHA_A, SHA_B, RUN)).toBe(true);
    expect(h.argvs()).toEqual([isAncestorArgv(M, SHA_A, SHA_B)]);
  });
  it('an argument that is neither a sha nor a safe ref name is invalid_input', async () => {
    const h = makeHarness();
    expect((await isAncestor(h.ctx, 'a b', R).catch((x) => x)).kind).toBe('invalid_input');
    expect((await isAncestor(h.ctx, '--all', R).catch((x) => x)).kind).toBe('invalid_input');
  });
  it('any other exit code throws a GitError (unknown revision is ref_missing)', async () => {
    const h = makeHarness({ routes: [{ when: ANC, reply: { exitCode: 128, stderr: 'fatal: Not a valid object name zzz' } }] });
    expect((await isAncestor(h.ctx, SHA_A, R).catch((x) => x)).kind).toBe('ref_missing');
  });
});
