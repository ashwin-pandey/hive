import { describe, it, expect } from 'vitest';
import { createTestEnv } from '../../src/testing/test-env';
import { makeEffectCtx } from '../../src/testing/make-effect-ctx';
import { seedRun, seedTask } from '../../src/testing/seed';
import { kickEffect } from '../../src/effects/kick-effect';
import { commitTaskWork } from '../../src/effects/commit-task-work';
import { noopPreEffect } from '../../src/effects/noop-pre-effect';

describe('kickEffect', () => {
  it('queues a POST closure that kicks the engine once', async () => {
    const env = createTestEnv();
    const ec = env.db.tx((t) => { const e = makeEffectCtx(env, t); kickEffect(e); return e; });
    expect(env.kicks.count).toBe(0);
    expect(ec.post.length).toBe(1);
    await ec.post[0]!();
    expect(env.kicks.count).toBe(1);
  });
});
describe('commitTaskWork and noopPreEffect', () => {
  it('are markers: no patch, no post, no events', () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'building' });
    env.db.tx((t) => { for (const fn of [commitTaskWork, noopPreEffect]) { const ec = makeEffectCtx(env, t); fn(ec); expect(ec.patch).toEqual({}); expect(ec.post).toEqual([]); } });
    expect(env.db.tables.events.length).toBe(0);
    expect(env.git.calls.length).toBe(0);
  });
});
