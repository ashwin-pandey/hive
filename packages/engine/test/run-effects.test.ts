import { describe, it, expect } from 'vitest';
import { createTestEnv } from '../src/testing/test-env';
import { makeEffectCtx } from '../src/testing/make-effect-ctx';
import { seedRun, seedTask } from '../src/testing/seed';
import { runEffects, type EffectRegistry } from '../src/run-effects';
import { runPosts } from '../src/run-posts';
import { CasFailure } from '../src/cas-failure';

describe('runEffects', () => {
  it('runs the named effects in order and passes the suffix after the colon', () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1 });
    const seen: Array<[string, string | null]> = [];
    const reg: EffectRegistry = {
      close_session: (ec) => { seen.push(['close_session', ec.suffix]); },
      set_needs_reason: (ec) => { seen.push(['set_needs_reason', ec.suffix]); },
    };
    env.db.tx((t) => {
      const ec = makeEffectCtx(env, t);
      runEffects(['close_session', 'set_needs_reason:attempts_exhausted'], ec, reg);
    });
    expect(seen).toEqual([['close_session', null], ['set_needs_reason', 'attempts_exhausted']]);
  });
  it('an empty list does nothing', () => {
    const env = createTestEnv();
    env.db.tx((t) => { runEffects([], makeEffectCtx(env, t), {}); });
  });
  it('throws for an unknown effect name', () => {
    const env = createTestEnv();
    env.db.tx((t) => {
      expect(() => runEffects(['nope'], makeEffectCtx(env, t), {})).toThrow('unknown effect nope');
    });
  });
});

describe('CasFailure', () => {
  it('is an Error subclass', () => {
    const e = new CasFailure();
    expect(e).toBeInstanceOf(Error);
    expect(e).toBeInstanceOf(CasFailure);
    expect(e.name).toBe('CasFailure');
  });
});

describe('runPosts', () => {
  it('awaits every closure in order', async () => {
    const env = createTestEnv();
    const seen: number[] = [];
    await runPosts(env.ctx, 'r-000001', [async () => { seen.push(1); }, async () => { seen.push(2); }], 'task:x');
    expect(seen).toEqual([1, 2]);
    expect(env.db.tables.events.length).toBe(0);
  });
  it('a throwing closure is logged and written as an error event; later closures still run', async () => {
    const env = createTestEnv();
    const seen: number[] = [];
    await runPosts(env.ctx, 'r-000001', [async () => { throw new Error('boom'); }, async () => { seen.push(2); }], 'task:r-000001.t1');
    expect(seen).toEqual([2]);
    expect(env.db.tables.events.length).toBe(1);
    expect(env.db.tables.events[0]).toMatchObject({ kind: 'error', run_id: 'r-000001', task_id: null, session_id: null, payload: { code: 'post_effect', message: 'boom', scope: 'task:r-000001.t1' } });
    expect(env.log.find('job.error')[0]!.fields).toEqual({ job: 'task:r-000001.t1', error: 'boom' });
  });
  it('accepts a null run id', async () => {
    const env = createTestEnv();
    await runPosts(env.ctx, null, [async () => { throw new Error('x'); }], 's');
    expect(env.db.tables.events[0]!.run_id).toBeNull();
  });
});
