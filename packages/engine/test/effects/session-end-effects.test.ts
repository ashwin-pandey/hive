import { describe, it, expect } from 'vitest';
import { createTestEnv } from '../../src/testing/test-env';
import { makeEffectCtx } from '../../src/testing/make-effect-ctx';
import { seedRun, seedTask, seedSession, T0 } from '../../src/testing/seed';
import { killProcessGroup } from '../../src/effects/kill-process-group';
import { classifyOutcomeEffect } from '../../src/effects/classify-outcome-effect';
import { makeFinish, makeSummary } from '../../src/testing/fake-finish';

const sess = (env: ReturnType<typeof createTestEnv>) => { seedRun(env.db); seedTask(env.db, { n: 1, state: 'building' }); return seedSession(env.db, { state: 'running' }); };
describe('classifyOutcomeEffect', () => {
  it('copies the classification and the token summary into the patch and clears the pid', () => {
    const env = createTestEnv();
    const s = sess(env);
    const finish = makeFinish({ summary: makeSummary({ model: 'sonnet', provider_session_id: 'p9', tokens: { tokens_in: 100, tokens_out: 50, input_tokens: 80, cache_creation_tokens: 0, cache_read_tokens: 20, cost_usd: null } }) });
    const classification = { outcome: 'done' as const, exit_reason: 'exited' as const, result_status: 'done' as const, verdict: null, limit: null, rule: 'R7' };
    env.db.tx((t) => { const ec = makeEffectCtx(env, t, { machine: 'session', session: s, params: { classification, finish } }); classifyOutcomeEffect(ec); expect(ec.patch).toEqual({ outcome: 'done', exit_reason: 'exited', result_status: 'done', verdict: null, ended_at: T0, tokens_in: 100, tokens_out: 50, model_used: 'sonnet', provider_session_id: 'p9', pid: null }); });
  });
  it('throws without a classification', () => {
    const env = createTestEnv();
    const s = sess(env);
    env.db.tx((t) => { expect(() => classifyOutcomeEffect(makeEffectCtx(env, t, { machine: 'session', session: s }))).toThrow('classification missing'); });
  });
});
describe('killProcessGroup', () => {
  it.each([['kill_cancel', 'cancel'], ['kill_skip', 'skip'], ['kill_run_cancel', 'run_cancel'], ['timeout', 'timeout'], ['reaped', 'reap']])('event %s cancels the live run with reason %s after commit', async (event, reason) => {
    const env = createTestEnv();
    const s = sess(env);
    const run = env.adapter.run({ sessionId: s.id } as never, () => undefined);
    env.state.live.set(s.id, { id: s.id, run, adapter: env.adapter, taskId: s.task_id, runId: s.run_id, role: 'builder', buffer: [], flushTimer: null, startedMono: 0 });
    const ec = env.db.tx((t) => { const e = makeEffectCtx(env, t, { machine: 'session', session: s, event }); killProcessGroup(e); return e; });
    expect(env.adapter.cancels.length).toBe(0);
    await ec.post[0]!();
    expect(env.adapter.cancels).toEqual([{ reason, pid: 4000 }]);
    expect(env.log.find('session.kill')[0]!.fields).toEqual({ session: s.id, reason });
  });
  it('queues nothing when the session is not live in this process', () => {
    const env = createTestEnv();
    const s = sess(env);
    env.db.tx((t) => { const e = makeEffectCtx(env, t, { machine: 'session', session: s, event: 'timeout' }); killProcessGroup(e); expect(e.post.length).toBe(0); });
  });
});
