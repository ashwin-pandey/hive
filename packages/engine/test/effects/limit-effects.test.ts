import { describe, it, expect } from 'vitest';
import { createTestEnv } from '../../src/testing/test-env';
import { makeEffectCtx } from '../../src/testing/make-effect-ctx';
import { seedRun, seedTask, seedWorld, T0 } from '../../src/testing/seed';
import { recordLimitReset } from '../../src/effects/record-limit-reset';
import { pauseRunIfSetting } from '../../src/effects/pause-run-if-setting';

const limit = { resets_at: 1800003600000, account_id: 'a_000001' as const };
describe('recordLimitReset (scenario 7)', () => {
  it('parks the account, sets task wait_until and writes limit.hit', () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedWorld(env.db);
    seedTask(env.db, { n: 1, state: 'building' });
    env.db.tx((t) => { const ec = makeEffectCtx(env, t, { params: { limit, session_id: 's_00000001' } }); recordLimitReset(ec); expect(ec.patch).toEqual({ wait_until: 1800003600000 }); });
    expect(env.db.tables.accounts.get('a_000001')!.limit_until).toBe(1800003600000);
    expect(env.db.tables.events).toEqual([expect.objectContaining({ kind: 'limit.hit', run_id: 'r-000001', task_id: 'r-000001.t1', session_id: 's_00000001', ts: T0, payload: { account_id: 'a_000001', resets_at: 1800003600000 } })]);
  });
  it('keeps the later of the existing limit_until and the new reset', () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedWorld(env.db);
    seedTask(env.db, { n: 1, state: 'building' });
    env.db.tables.accounts.get('a_000001')!.limit_until = 1800009999999;
    env.db.tx((t) => { recordLimitReset(makeEffectCtx(env, t, { params: { limit } })); });
    expect(env.db.tables.accounts.get('a_000001')!.limit_until).toBe(1800009999999);
    expect(env.db.tables.events[0]!.session_id).toBeNull();
  });
  it('throws when params.limit is missing', () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'building' });
    env.db.tx((t) => { expect(() => recordLimitReset(makeEffectCtx(env, t))).toThrow('limit params missing'); });
  });
});
describe('pauseRunIfSetting', () => {
  it('fires run limit_hit (expected running) when the setting is on and the run is running', () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'building' });
    env.db.tables.settings.pause_run_on_limit = true;
    env.db.tx((t) => { pauseRunIfSetting(makeEffectCtx(env, t)); });
    expect(env.nested).toEqual([{ kind: 'run', id: 'r-000001', event: 'limit_hit', expected_from: 'running', params: undefined, later: false }]);
  });
  it('does nothing when the setting is off or the run is not running', () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'building' });
    env.db.tx((t) => { pauseRunIfSetting(makeEffectCtx(env, t)); });
    env.db.tables.settings.pause_run_on_limit = true;
    env.db.tables.runs.get('r-000001')!.state = 'paused';
    env.db.tx((t) => { pauseRunIfSetting(makeEffectCtx(env, t)); });
    expect(env.nested).toEqual([]);
  });
  it('adopts the post closures of the nested run event', async () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'building' });
    env.db.tables.settings.pause_run_on_limit = true;
    env.db.tx((t) => {
      const ec = makeEffectCtx(env, t);
      const fn = async () => undefined;
      ec.apply = { ...ec.apply, run: () => ({ applied: true, from: 'running', to: 'paused', post: [fn] }) };
      pauseRunIfSetting(ec);
      expect(ec.post).toEqual([fn]);
    });
  });
});
