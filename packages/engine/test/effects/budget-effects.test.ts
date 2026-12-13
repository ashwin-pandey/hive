import { describe, it, expect } from 'vitest';
import { createTestEnv } from '../../src/testing/test-env';
import { makeEffectCtx } from '../../src/testing/make-effect-ctx';
import { seedRun, seedTask, T0 } from '../../src/testing/seed';
import { setSessionBudget } from '../../src/effects/set-session-budget';
import { setFastTest } from '../../src/effects/set-fast-test';

describe('setSessionBudget', () => {
  it('sets 10 + 3 * taskCount from settings and approved_at', () => {
    const env = createTestEnv();
    seedRun(env.db, { state: 'awaiting_approval', session_budget: null });
    seedTask(env.db, { n: 1 }); seedTask(env.db, { n: 2 });
    env.db.tx((t) => { const ec = makeEffectCtx(env, t, { machine: 'run', task: null }); setSessionBudget(ec); expect(ec.patch).toEqual({ session_budget: 16, approved_at: T0 }); });
    env.db.tables.settings.run_budget_base = 4;
    env.db.tables.settings.run_budget_per_task = 5;
    env.db.tx((t) => { const ec = makeEffectCtx(env, t, { machine: 'run', task: null }); setSessionBudget(ec); expect(ec.patch.session_budget).toBe(14); });
  });
});
describe('setFastTest', () => {
  it('patches fast_test from params and throws when missing', () => {
    const env = createTestEnv();
    seedRun(env.db, { fast_test: null });
    env.db.tx((t) => {
      const ec = makeEffectCtx(env, t, { machine: 'run', task: null, params: { fast_test: ['pnpm', 'test'] } }); setFastTest(ec); expect(ec.patch).toEqual({ fast_test: ['pnpm', 'test'] });
      expect(() => setFastTest(makeEffectCtx(env, t, { machine: 'run', task: null }))).toThrow('fast_test missing');
    });
  });
});
