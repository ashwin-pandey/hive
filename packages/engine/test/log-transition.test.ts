import { describe, it, expect } from 'vitest';
import { createTestEnv } from '../src/testing/test-env';
import { seedRun, seedTask, seedSession } from '../src/testing/seed';
import { makeFinish, makeSummary } from '../src/testing/fake-finish';
import { logTransition } from '../src/log-transition';

const ok = (from: string, to: string) => ({ applied: true as const, from, to, post: [] });

describe('logTransition', () => {
  it('logs task.transition with the counters of the stored row', () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'ready', attempt: 1, infra_attempt: 2, conflict_rounds: 1, format_retries: 1 });
    logTransition(env.ctx, 'task', 'r-000001.t1', ok('checking', 'ready'), 'checks_fail');
    expect(env.log.lines).toEqual([{ level: 'info', msg: 'task.transition', fields: { task: 'r-000001.t1', from: 'checking', to: 'ready', event: 'checks_fail', attempt: 1, infra: 2, conflicts: 1, fmt: 1 } }]);
  });
  it('logs run.transition with the pause_reason of the stored run', () => {
    const env = createTestEnv();
    seedRun(env.db, { state: 'paused', pause_reason: 'budget' });
    logTransition(env.ctx, 'run', 'r-000001', ok('running', 'paused'), 'budget_exhausted');
    expect(env.log.find('run.transition')[0]!.fields).toEqual({ run: 'r-000001', from: 'running', to: 'paused', event: 'budget_exhausted', pause_reason: 'budget' });
  });
  it('logs session.running for spawn_ok with the stored pid', () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedSession(env.db, { state: 'running', pid: 4242 });
    logTransition(env.ctx, 'session', 's_00000001', ok('starting', 'running'), 'spawn_ok');
    expect(env.log.lines.map((l) => l.msg)).toEqual(['session.running']);
    expect(env.log.lines[0]!.fields).toEqual({ session: 's_00000001', pid: 4242 });
  });
  it('logs session.end when the session ended, with values from params', () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedSession(env.db, { state: 'ended', outcome: 'crashed', exit_reason: 'timeout', tokens_in: 3, tokens_out: 4 });
    const finish = makeFinish({ duration_ms: 777, summary: makeSummary({ tokens: { tokens_in: 3, tokens_out: 4, input_tokens: 3, cache_creation_tokens: 0, cache_read_tokens: 0, cost_usd: 0.25 } }) });
    logTransition(env.ctx, 'session', 's_00000001', ok('running', 'ended'), 'timeout', { finish, exit_code: null });
    expect(env.log.find('session.end')[0]!.fields).toEqual({ session: 's_00000001', outcome: 'crashed', exit_reason: 'timeout', rule: null, exit_code: null, dur_ms: 777, tokens_in: 3, tokens_out: 4, cost_usd: 0.25 });
  });
  it('logs nothing for a refused result, a settle, or a missing row', () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedSession(env.db, { state: 'closed' });
    logTransition(env.ctx, 'task', 'r-000001.t1', { applied: false, reason: 'cas' }, 'x');
    logTransition(env.ctx, 'session', 's_00000001', ok('ended', 'closed'), 'settle');
    logTransition(env.ctx, 'task', 'r-000001.t9', ok('ready', 'building'), 'dispatch_build');
    expect(env.log.lines).toEqual([]);
  });
});
