import { describe, it, expect } from 'vitest';
import { createTestEnv } from '../../src/testing/test-env';
import { makeEffectCtx } from '../../src/testing/make-effect-ctx';
import { makeHandle } from '../../src/testing/make-handle';
import { seedRun, seedTask, seedSession, seedWorld, T0 } from '../../src/testing/seed';

describe('createTestEnv', () => {
  it('wires deterministic ports into an EngineCtx', () => {
    const env = createTestEnv();
    expect(env.ctx.deps).toBe(env.deps);
    expect(env.ctx.state).toBe(env.state);
    expect(env.deps.db).toBe(env.db);
    expect(env.deps.clock.now()).toBe(T0);
    expect(env.deps.config.home).toBe('/home/orch');
    expect(env.deps.config.caps).toEqual({ quality_attempts: 3, infra_attempts: 3, conflict_rounds: 2, format_retries: 1, fix_rounds: 2, planner_attempts: 3, reap_free: 5 });
    expect(env.deps.config.scheduler.tick_interval_ms).toBe(1000);
    expect(env.deps.paths.taskWorktree('r-000001.t1')).toBe('/home/orch/work/r-000001/r-000001.t1');
    expect(env.deps.claudeBin).toBe('/usr/local/bin/claude');
    expect(env.deps.universalDefault).toBe('UNIVERSAL DEFAULT');
    expect(env.deps.adapters.claude_code).toBe(env.adapter);
    expect(env.deps.adapters.fake).toBe(env.adapter);
    expect(env.deps.git).toBe(env.git);
    expect(env.state.proc).toBe(env.proc);
  });
  it('kick counts calls instead of scheduling work', () => {
    const env = createTestEnv();
    env.ctx.kick();
    env.ctx.kick();
    expect(env.kicks.count).toBe(2);
    expect(env.timers.count()).toBe(0);
  });
  it('alivePids feeds the fake process table', () => {
    const env = createTestEnv({ alivePids: [4242] });
    expect(() => env.proc.kill(4242, 0)).not.toThrow();
    expect(() => createTestEnv().proc.kill(4242, 0)).toThrow();
  });
});

describe('makeEffectCtx', () => {
  it('fills defaults from r-000001 and its task t1 and records nested applies', () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'building' });
    env.db.tx((t) => {
      const ec = makeEffectCtx(env, t);
      expect(ec.machine).toBe('task');
      expect(ec.event).toBe('test_event');
      expect(ec.suffix).toBeNull();
      expect(ec.task!.id).toBe('r-000001.t1');
      expect(ec.run!.id).toBe('r-000001');
      expect(ec.session).toBeNull();
      expect(ec.patch).toEqual({});
      expect(ec.params).toEqual({});
      expect(ec.post).toEqual([]);
      expect(ec.now).toBe(T0);
      expect(ec.ctx).toBe(env.ctx);
      const r = ec.apply.task('r-000001.t1', 'cancel', { expected_from: 'building', params: { failure_text: 'x' } });
      expect(r).toEqual({ applied: true, from: 'building', to: 'building', post: [] });
      ec.apply.session('s_00000001', 'settle', { expected_from: 'ended' });
    });
    expect(env.nested).toEqual([
      { kind: 'task', id: 'r-000001.t1', event: 'cancel', expected_from: 'building', params: { failure_text: 'x' }, later: false },
      { kind: 'session', id: 's_00000001', event: 'settle', expected_from: 'ended', params: undefined, later: false },
    ]);
  });
  it('overrides replace defaults', () => {
    const env = createTestEnv();
    env.db.tx((t) => {
      const ec = makeEffectCtx(env, t, { machine: 'run', suffix: 'user', params: { notes: ['a'] } });
      expect(ec.machine).toBe('run');
      expect(ec.suffix).toBe('user');
      expect(ec.params).toEqual({ notes: ['a'] });
      expect(ec.task).toBeNull();
      expect(ec.run).toBeNull();
    });
  });
});

describe('makeHandle', () => {
  it('builds a SessionHandle from the stored rows', () => {
    const env = createTestEnv();
    seedWorld(env.db);
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'building' });
    seedSession(env.db, { state: 'starting' });
    const h = makeHandle(env, 's_00000001');
    expect(h.session.id).toBe('s_00000001');
    expect(h.task!.id).toBe('r-000001.t1');
    expect(h.run.id).toBe('r-000001');
    expect(h.profile.id).toBe('pf_000001');
    expect(h.account.id).toBe('a_000001');
    expect(h.kind).toBe('builder');
    expect(h.was_merge_conflict).toBe(false);
    expect(makeHandle(env, 's_00000001', { was_merge_conflict: true }).was_merge_conflict).toBe(true);
  });
  it('maps roles to kinds, planner sessions have no task, a missing session throws', () => {
    const env = createTestEnv();
    seedWorld(env.db);
    seedRun(env.db, { state: 'planning' });
    seedSession(env.db, { role: 'planner', task_id: null, profile_id: 'pf_000003' });
    seedSession(env.db, { role: 'qa', task_id: null, profile_id: 'pf_000002' });
    const p = makeHandle(env, 's_00000001');
    expect(p.kind).toBe('planner');
    expect(p.task).toBeNull();
    expect(makeHandle(env, 's_00000002').kind).toBe('qa');
    expect(() => makeHandle(env, 's_00000009')).toThrow('missing session');
  });
});
