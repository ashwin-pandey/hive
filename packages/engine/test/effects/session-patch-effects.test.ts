import { describe, it, expect } from 'vitest';
import { createTestEnv } from '../../src/testing/test-env';
import { makeEffectCtx } from '../../src/testing/make-effect-ctx';
import { seedRun, seedTask, seedSession, T0 } from '../../src/testing/seed';
import { recordPid } from '../../src/effects/record-pid';
import { setOutcome } from '../../src/effects/set-outcome';
import { setExitReason } from '../../src/effects/set-exit-reason';
import { makeFinish, makeSummary } from '../../src/testing/fake-finish';

const sess = (env: ReturnType<typeof createTestEnv>) => { seedRun(env.db); seedTask(env.db, { n: 1, state: 'building' }); return seedSession(env.db, { state: 'running' }); };
describe('session patch effects', () => {
  it('recordPid, setOutcome, setExitReason', () => {
    const env = createTestEnv();
    const s = sess(env);
    env.db.tx((t) => {
      const a = makeEffectCtx(env, t, { machine: 'session', session: s, params: { pid: 4242 } }); recordPid(a); expect(a.patch).toEqual({ pid: 4242 });
      const b = makeEffectCtx(env, t, { machine: 'session', session: s, suffix: 'crashed' }); setOutcome(b); expect(b.patch).toEqual({ outcome: 'crashed', ended_at: T0 });
      const c = makeEffectCtx(env, t, { machine: 'session', session: s, suffix: 'timeout' }); setExitReason(c); expect(c.patch).toEqual({ exit_reason: 'timeout' });
      const d = makeEffectCtx(env, t, { machine: 'session', session: s }); recordPid(d); expect(d.patch).toEqual({ pid: null });
    });
  });
  it('setOutcome also copies tokens, model and provider session id when params.finish is given', () => {
    const env = createTestEnv();
    const s = sess(env);
    const finish = makeFinish({ summary: makeSummary({ model: 'haiku', provider_session_id: 'p1', tokens: { tokens_in: 10, tokens_out: 5, input_tokens: 7, cache_creation_tokens: 1, cache_read_tokens: 2, cost_usd: 0.1 } }) });
    env.db.tx((t) => { const ec = makeEffectCtx(env, t, { machine: 'session', session: s, suffix: 'crashed', params: { finish } }); setOutcome(ec); expect(ec.patch).toEqual({ outcome: 'crashed', ended_at: T0, tokens_in: 10, tokens_out: 5, model_used: 'haiku', provider_session_id: 'p1' }); });
  });
});
