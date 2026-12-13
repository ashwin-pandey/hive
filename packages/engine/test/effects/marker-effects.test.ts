import { describe, it, expect } from 'vitest';
import { createTestEnv } from '../../src/testing/test-env';
import { makeEffectCtx } from '../../src/testing/make-effect-ctx';
import { seedRun, seedTask } from '../../src/testing/seed';
import { noopPlannerMarker } from '../../src/effects/noop-planner-marker';
import { noopMergeCleanup } from '../../src/effects/noop-merge-cleanup';
import { abortMergeJob } from '../../src/effects/abort-merge-job';

describe('marker effects', () => {
  it.each([['noopPlannerMarker', noopPlannerMarker], ['noopMergeCleanup', noopMergeCleanup], ['abortMergeJob', abortMergeJob]])('%s changes nothing', (_n, fn) => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'merging' });
    env.db.tx((t) => { const ec = makeEffectCtx(env, t); fn(ec); expect(ec.patch).toEqual({}); expect(ec.post).toEqual([]); });
    expect(env.db.tables.events.length).toBe(0);
    expect(env.nested).toEqual([]);
    expect(env.git.calls.length).toBe(0);
  });
});
