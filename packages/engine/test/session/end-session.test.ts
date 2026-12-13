import { describe, it, expect } from 'vitest';
import { createTestEnv } from '../../src/testing/test-env';
import { makeHandle } from '../../src/testing/make-handle';
import { makeFinish, makeSummary } from '../../src/testing/fake-finish';
import { seedRun, seedTask, seedSession, seedWorld } from '../../src/testing/seed';
import { endSession } from '../../src/end-session';
import { makeSpawnFailureFinish } from '../../src/spawn-failure-finish';

const result = { status: 'done', summary: 'Done it', files_changed: ['a.ts'], notes_for_memory: [], open_questions: [], assumptions: [] };
const valid = { file: { state: 'valid' as const, result_status: 'done' as const, verdict: null }, result, verdict: null, planner_json: null, errors: [] as string[] };
const missing = { file: { state: 'missing' as const, result_status: null, verdict: null }, result: null, verdict: null, planner_json: null, errors: [] as string[] };
function setup(sessionState: 'running' | 'starting' | 'ended' = 'running', taskState: 'building' | 'cancelled' = 'building', sessOver = {}) {
  const env = createTestEnv();
  seedWorld(env.db); seedRun(env.db); seedTask(env.db, { n: 1, state: taskState }); seedSession(env.db, { state: sessionState, ...sessOver });
  return { env, h: makeHandle(env, 's_00000001') };
}
describe('makeSpawnFailureFinish', () => {
  it('builds a spawn_failed finish with the message in stderr_tail and an empty summary', () => {
    const f = makeSpawnFailureFinish('git exploded');
    expect(f).toMatchObject({ exit_code: null, signal: null, spawn_failed: true, cancel_reason: null, duration_ms: 0, stderr_tail: 'git exploded', raw_truncated: false, oversize_lines: 0, parse_errors: 0 });
    expect(f.summary).toMatchObject({ result: null, usage: null, denials: [], final_text: null, tokens: { tokens_in: 0, tokens_out: 0 } });
  });
});
describe('endSession', () => {
  it('normal exit with a valid done result: session classified done and closed, task moves to checking, kick', async () => {
    const { env, h } = setup();
    env.fs.files.set(env.deps.paths.resultFile('r-000001', 1, 0), JSON.stringify(result));
    await endSession(env.ctx, h, makeFinish({ exit_code: 0 }), valid, null);
    expect(env.db.tables.sessions.get('s_00000001')).toMatchObject({ state: 'closed', outcome: 'done', exit_reason: 'exited', result_status: 'done' });
    expect(env.db.tables.tasks.get('r-000001.t1')!.state).toBe('checking');
    expect(env.fs.files.has('/home/orch/logs/r-000001/s_00000001.end.json')).toBe(true);
    expect(env.kicks.count).toBeGreaterThan(0);
  });
  it('spawn failure ends a starting session as crashed/spawn_failed; the task goes back to ready with one infra attempt', async () => {
    const { env, h } = setup('starting', 'building', { pid: null });
    await endSession(env.ctx, h, makeSpawnFailureFinish('no such file'), missing, null);
    expect(env.db.tables.sessions.get('s_00000001')).toMatchObject({ state: 'closed', outcome: 'crashed', exit_reason: 'spawn_failed' });
    expect(env.db.tables.tasks.get('r-000001.t1')).toMatchObject({ state: 'ready', infra_attempt: 1 });
  });
  it('a timeout cancel ends the session as crashed/timeout and the task failure text names it', async () => {
    const { env, h } = setup();
    await endSession(env.ctx, h, makeFinish({ exit_code: null, signal: 'SIGTERM', cancel_reason: 'timeout', stderr_tail: 'last words' }), missing, null);
    expect(env.db.tables.sessions.get('s_00000001')).toMatchObject({ state: 'closed', outcome: 'crashed', exit_reason: 'timeout' });
    expect(env.db.tables.tasks.get('r-000001.t1')).toMatchObject({ state: 'ready', infra_attempt: 1 });
    expect(env.db.tables.tasks.get('r-000001.t1')!.last_failure).toBe('Session ended abnormally (timeout). stderr: last words');
  });
  it('a limit hit parks the account and gives the task a limit wait (scenario 7)', async () => {
    const { env, h } = setup();
    const summary = makeSummary({ worst_rate_status: 'rejected', rejected_resets_at: 1800003600000 });
    await endSession(env.ctx, h, makeFinish({ exit_code: 1, summary }), missing, null);
    expect(env.db.tables.accounts.get('a_000001')!.limit_until).toBe(1800003600000);
    expect(env.db.tables.tasks.get('r-000001.t1')).toMatchObject({ state: 'ready', wait_reason: 'limit', wait_until: 1800003600000, attempt: 0, infra_attempt: 0 });
  });
  it('a control already ended the session: the cancel event is a no-op and the session is only settled', async () => {
    const { env, h } = setup('ended', 'cancelled', { outcome: 'crashed', exit_reason: 'killed_cancel', ended_at: 1800000000000 });
    await endSession(env.ctx, h, makeFinish({ exit_code: null, signal: 'SIGTERM', cancel_reason: 'cancel' }), missing, null);
    expect(env.db.tables.sessions.get('s_00000001')).toMatchObject({ state: 'closed', exit_reason: 'killed_cancel' });
    expect(env.db.tables.tasks.get('r-000001.t1')!.state).toBe('cancelled');
  });
  it('during shutdown a shutdown cancel changes nothing: the row stays running for the next start to reap', async () => {
    const { env, h } = setup();
    env.state.shuttingDown = true;
    await endSession(env.ctx, h, makeFinish({ exit_code: null, signal: 'SIGTERM', cancel_reason: 'shutdown' }), missing, null);
    expect(env.db.tables.sessions.get('s_00000001')!.state).toBe('running');
    expect(env.db.tables.events.length).toBe(0);
    expect(env.fs.files.size).toBe(0);
  });
});
