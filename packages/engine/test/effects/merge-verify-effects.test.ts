import { describe, it, expect } from 'vitest';
import { createTestEnv } from '../../src/testing/test-env';
import { makeEffectCtx } from '../../src/testing/make-effect-ctx';
import { seedRun, seedTask } from '../../src/testing/seed';
import { verifyMerged } from '../../src/effects/verify-merged';
import { recordMergedSha } from '../../src/effects/record-merged-sha';

describe('verifyMerged', () => {
  it('asks git whether the task branch is an ancestor of the run branch', async () => {
    const env = createTestEnv();
    expect(await verifyMerged(env.ctx, 'r-000001', 'orch/r-000001/t1')).toBe(true);
    expect(env.git.callsOf('isAncestor')[0]!.args).toEqual(['orch/r-000001/t1', 'orch/r-000001/run', 'r-000001']);
    env.git.results.isAncestor = false;
    expect(await verifyMerged(env.ctx, 'r-000001', 'orch/r-000001/t1')).toBe(false);
  });
  it('a git error counts as not merged', async () => {
    const env = createTestEnv();
    env.git.failures.isAncestor = new Error('no ref');
    expect(await verifyMerged(env.ctx, 'r-000001', 'orch/r-000001/t1')).toBe(false);
  });
});
describe('recordMergedSha', () => {
  it('patches merged_sha from params and uses null when missing', () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'merging' });
    env.db.tx((t) => {
      const a = makeEffectCtx(env, t, { params: { merged_sha: 'd'.repeat(40) } }); recordMergedSha(a); expect(a.patch).toEqual({ merged_sha: 'd'.repeat(40) });
      const b = makeEffectCtx(env, t); recordMergedSha(b); expect(b.patch).toEqual({ merged_sha: null });
    });
  });
});
