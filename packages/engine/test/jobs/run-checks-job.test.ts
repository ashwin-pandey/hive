import { describe, it, expect } from 'vitest';
import { createTestEnv } from '../../src/testing/test-env';
import { seedRun, seedTask, seedSession, defaultContract } from '../../src/testing/seed';
import { runChecksJob } from '../../src/run-checks-job';

const failRow = (kind: 'scope' | 'protected' | 'empty_diff', tail: string) => ({ kind, check_id: kind, label: kind, status: 'fail' as const, exit_code: null, duration_ms: 2, output_tail: tail });
function setup(taskOver: object = {}) {
  const env = createTestEnv();
  seedRun(env.db);
  seedTask(env.db, { n: 1, state: 'checking', title: 'Core', ...taskOver });
  seedSession(env.db, { state: 'closed', outcome: 'done', exit_reason: 'exited' });
  env.git.results.diffNames = ['src/a.ts'];
  return env;
}
const task = (env: ReturnType<typeof createTestEnv>) => env.db.tables.tasks.get('r-000001.t1')!;
describe('runChecksJob', () => {
  it('all checks pass: worktree, commit, diff, four check kinds in order, scope row carries the tip, task moves to qa', async () => {
    const env = setup();
    await runChecksJob(env.ctx, 'r-000001.t1');
    expect(env.git.calls.map((c) => c.method)).toEqual(['resolveRef', 'addWorktree', 'finalCommit', 'diffNames']);
    expect(env.git.callsOf('finalCommit')[0]!.args).toEqual(['r-000001.t1', 't1: Core', false]);
    expect(env.exit.calls.map((c) => c.method)).toEqual(['scopeCheck', 'protectedCheck', 'emptyDiffCheck', 'runContract']);
    expect(env.exit.calls[0]!.args).toEqual([defaultContract(), ['src/a.ts']]);
    expect(task(env)).toMatchObject({ state: 'qa' });
    const rows = env.db.tables.checks;
    expect(rows.map((r) => [r.kind, r.check_id, r.status])).toEqual([['scope', 'scope', 'pass'], ['protected', 'protected', 'pass'], ['empty_diff', 'empty_diff', 'pass'], ['contract', 'test', 'pass']]);
    expect(rows[0]!.output_tail).toBe('tip:' + 'c'.repeat(40));
    expect(rows[0]!.session_id).toBe('s_00000001');
  });
  it('scenario 3: a failing scope check skips the contract checks (recorded as skipped), counts an attempt, and the failure text names the check', async () => {
    const env = setup();
    env.exit.overrides.scopeCheck = () => failRow('scope', 'src/x.ts is outside the allowed scope');
    await runChecksJob(env.ctx, 'r-000001.t1');
    expect(env.exit.calls.map((c) => c.method)).toEqual(['scopeCheck', 'protectedCheck', 'emptyDiffCheck']);
    expect(task(env)).toMatchObject({ state: 'ready', attempt: 1 });
    expect(task(env).last_failure).toBe('scope/scope: fail (exit none)\nsrc/x.ts is outside the allowed scope');
    expect(env.db.tables.checks.map((r) => [r.check_id, r.status, r.exit_code, r.duration_ms, r.output_tail === '' || r.check_id === 'scope'])).toEqual([['scope', 'fail', null, 2, true], ['protected', 'pass', null, 0, true], ['empty_diff', 'pass', null, 0, true], ['test', 'skipped', null, 0, true]]);
    expect(env.db.tables.checks[0]!.output_tail).toBe('tip:' + 'c'.repeat(40) + '\nsrc/x.ts is outside the allowed scope');
  });
  it('a failing contract check fails the task with its output tail', async () => {
    const env = setup();
    env.exit.overrides.runContract = async () => [{ kind: 'contract' as const, check_id: 'test', label: 'Unit tests', status: 'fail' as const, exit_code: 1, duration_ms: 900, output_tail: 'AssertionError' }];
    await runChecksJob(env.ctx, 'r-000001.t1');
    expect(task(env)).toMatchObject({ state: 'ready', attempt: 1, last_failure: 'contract/test: fail (exit 1)\nAssertionError' });
  });
  it('the third failed attempt goes to needs_you attempts_exhausted', async () => {
    const env = setup({ attempt: 2 });
    env.exit.overrides.emptyDiffCheck = () => failRow('empty_diff', 'no changes');
    await runChecksJob(env.ctx, 'r-000001.t1');
    expect(task(env)).toMatchObject({ state: 'needs_you', needs_reason: 'attempts_exhausted', attempt: 3 });
  });
  it('a commit failure is retried by the next tick twice and fails the attempt the third time', async () => {
    const env = setup();
    env.git.failures.finalCommit = new Error('index.lock exists');
    await runChecksJob(env.ctx, 'r-000001.t1');
    expect(task(env).state).toBe('checking');
    expect(env.state.commitRetries.get('r-000001.t1')).toBe(1);
    await runChecksJob(env.ctx, 'r-000001.t1');
    expect(env.state.commitRetries.get('r-000001.t1')).toBe(2);
    expect(task(env).state).toBe('checking');
    await runChecksJob(env.ctx, 'r-000001.t1');
    expect(task(env)).toMatchObject({ state: 'ready', attempt: 1, last_failure: 'Commit failed: index.lock exists' });
    expect(env.state.commitRetries.has('r-000001.t1')).toBe(false);
    expect(env.exit.calls.length).toBe(0);
  });
  it('a successful commit clears the retry counter', async () => {
    const env = setup();
    env.state.commitRetries.set('r-000001.t1', 2);
    await runChecksJob(env.ctx, 'r-000001.t1');
    expect(env.state.commitRetries.has('r-000001.t1')).toBe(false);
  });
  it('a task that is no longer checking is left alone; a result for a task cancelled meanwhile is discarded', async () => {
    const a = setup({ state: 'cancelled' });
    await runChecksJob(a.ctx, 'r-000001.t1');
    expect(a.git.calls.length).toBe(0);
    const b = setup();
    b.exit.overrides.runContract = async () => { b.db.tables.tasks.get('r-000001.t1')!.state = 'cancelled'; return [{ kind: 'contract' as const, check_id: 'test', label: 't', status: 'pass' as const, exit_code: 0, duration_ms: 1, output_tail: '' }]; };
    await runChecksJob(b.ctx, 'r-000001.t1');
    expect(b.db.tables.tasks.get('r-000001.t1')!.state).toBe('cancelled');
    expect(b.db.tables.checks.length).toBe(0);
  });
  it('a contract that allows empty work passes allow_empty to the commit', async () => {
    const env = setup({ contract_json: JSON.stringify({ ...defaultContract(), allow_empty: true }) });
    await runChecksJob(env.ctx, 'r-000001.t1');
    expect(env.git.callsOf('finalCommit')[0]!.args[2]).toBe(true);
  });
});
