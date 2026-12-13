import { describe, it, expect } from 'vitest';
import { createTestEnv } from '../src/testing/test-env';
import { seedRun, seedTask, seedSession, seedWorld } from '../src/testing/seed';
import { applyTaskEvent } from '../src/apply-task-event';

describe('applyTaskEvent (real effects)', () => {
  it('scenario 3: checks_fail records check rows, sets last_failure, increments attempt, logs task.transition', () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'checking' });
    const checks = [{ kind: 'scope' as const, check_id: 'scope', label: 'Scope', status: 'fail' as const, exit_code: null, duration_ms: 3, output_tail: 'tip:abc' }];
    const r = applyTaskEvent(env.ctx, 'r-000001.t1', 'checks_fail', { expected_from: 'checking', params: { checks, failure_text: 'scope/scope: fail' } });
    expect(r).toMatchObject({ applied: true, from: 'checking', to: 'ready' });
    expect(env.db.tables.tasks.get('r-000001.t1')).toMatchObject({ state: 'ready', attempt: 1, last_failure: 'scope/scope: fail' });
    expect(env.db.tables.checks.length).toBe(1);
    expect(env.db.tables.events.map((e) => e.kind)).toEqual(['check.recorded', 'task.state_changed']);
    expect(env.log.find('task.transition')[0]!.fields).toEqual({ task: 'r-000001.t1', from: 'checking', to: 'ready', event: 'checks_fail', attempt: 1, infra: 0, conflicts: 0, fmt: 0 });
  });
  it('scenario 7: build_limit parks the account, sets the wait, pauses the run by setting, queues the checkpoint commit', async () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedWorld(env.db);
    seedTask(env.db, { n: 1, state: 'building' });
    seedSession(env.db, { state: 'ended', outcome: 'limit_hit', exit_reason: 'exited' });
    env.db.tables.settings.pause_run_on_limit = true;
    const limit = { resets_at: 1800003600000, account_id: 'a_000001' as const };
    const r = applyTaskEvent(env.ctx, 'r-000001.t1', 'build_limit', { expected_from: 'building', params: { limit, session_id: 's_00000001' } });
    expect(r.applied).toBe(true);
    expect(env.db.tables.tasks.get('r-000001.t1')).toMatchObject({ state: 'ready', wait_reason: 'limit', wait_until: 1800003600000, attempt: 0, infra_attempt: 0 });
    expect(env.db.tables.accounts.get('a_000001')!.limit_until).toBe(1800003600000);
    expect(env.db.tables.runs.get('r-000001')).toMatchObject({ state: 'paused', pause_reason: 'limit' });
    expect(env.db.tables.sessions.get('s_00000001')!.state).toBe('closed');
    const kinds = env.db.tables.events.map((e) => e.kind);
    expect(kinds).toContain('limit.hit');
    expect(kinds.filter((k) => k === 'task.state_changed').length).toBe(1);
    expect(kinds.filter((k) => k === 'run.state_changed').length).toBe(1);
    expect(env.git.calls.length).toBe(0);
    if (r.applied) for (const p of r.post) await p();
    expect(env.git.callsOf('checkpointCommit').length).toBe(1);
  });
  it('merge_ok verifies nothing itself but records merged_sha and queues worktree and branch removal', async () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'merging' });
    const r = applyTaskEvent(env.ctx, 'r-000001.t1', 'merge_ok', { expected_from: 'merging', params: { merged_sha: 'd'.repeat(40) } });
    expect(env.db.tables.tasks.get('r-000001.t1')).toMatchObject({ state: 'merged', merged_sha: 'd'.repeat(40) });
    if (r.applied) for (const p of r.post) await p();
    expect(env.git.calls.map((c) => c.method)).toEqual(['removeWorktree', 'removeWorktree', 'deleteTaskBranch']);
  });
  it('refusals do not write anything and do not log a transition', () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'ready' });
    expect(applyTaskEvent(env.ctx, 'r-000001.t1', 'checks_pass', { expected_from: 'checking' })).toEqual({ applied: false, reason: 'cas' });
    expect(applyTaskEvent(env.ctx, 'r-000001.t1', 'merge_ok', { expected_from: 'ready' })).toEqual({ applied: false, reason: 'no_transition' });
    expect(applyTaskEvent(env.ctx, 'r-000001.t7', 'cancel', { expected_from: 'ready' })).toEqual({ applied: false, reason: 'missing' });
    expect(env.db.tables.events.length).toBe(0);
    expect(env.log.find('task.transition').length).toBe(0);
  });
});
