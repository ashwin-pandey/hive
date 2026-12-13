import { describe, it, expect } from 'vitest';
import { createTestEnv } from '../../src/testing/test-env';
import { makeEffectCtx } from '../../src/testing/make-effect-ctx';
import { seedRun, seedTask } from '../../src/testing/seed';
import { setPauseReason } from '../../src/effects/set-pause-reason';
import { resetCounters } from '../../src/effects/reset-counters';
import { bumpBudget } from '../../src/effects/bump-budget';

describe('pause and counter effects', () => {
  it('setPauseReason uses the suffix', () => {
    const env = createTestEnv();
    seedRun(env.db);
    env.db.tx((t) => { const ec = makeEffectCtx(env, t, { machine: 'run', suffix: 'final_check_failed' }); setPauseReason(ec); expect(ec.patch).toEqual({ pause_reason: 'final_check_failed' }); });
  });
  it('resetCounters zeroes the four counters', () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'needs_you', attempt: 3, infra_attempt: 2, conflict_rounds: 1, format_retries: 1 });
    env.db.tx((t) => { const ec = makeEffectCtx(env, t); resetCounters(ec); expect(ec.patch).toEqual({ attempt: 0, infra_attempt: 0, conflict_rounds: 0, format_retries: 0 }); });
  });
  it('bumpBudget adds config.budget.resume_extension (10) only for a budget pause', () => {
    const env = createTestEnv();
    seedRun(env.db, { state: 'paused', pause_reason: 'budget', session_budget: 12 });
    env.db.tx((t) => { const ec = makeEffectCtx(env, t, { machine: 'run' }); bumpBudget(ec); expect(ec.patch).toEqual({ session_budget: 22 }); });
    const env2 = createTestEnv();
    seedRun(env2.db, { state: 'paused', pause_reason: 'user', session_budget: 12 });
    env2.db.tx((t) => { const ec = makeEffectCtx(env2, t, { machine: 'run' }); bumpBudget(ec); expect(ec.patch).toEqual({}); });
    const env3 = createTestEnv();
    seedRun(env3.db, { state: 'paused', pause_reason: 'budget', session_budget: null });
    env3.db.tx((t) => { const ec = makeEffectCtx(env3, t, { machine: 'run' }); bumpBudget(ec); expect(ec.patch).toEqual({ session_budget: 10 }); });
  });
});
