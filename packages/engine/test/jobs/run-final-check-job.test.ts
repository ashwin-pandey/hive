import { describe, it, expect } from 'vitest';
import { createTestEnv } from '../../src/testing/test-env';
import { seedRun, seedTask, T0 } from '../../src/testing/seed';
import { runFinalCheckJob } from '../../src/run-final-check-job';

const run = (env: ReturnType<typeof createTestEnv>) => env.db.tables.runs.get('r-000001')!;
function setup(runOver: object = {}) {
  const env = createTestEnv();
  seedRun(env.db, { state: 'finishing', ...runOver });
  seedTask(env.db, { n: 1, state: 'merged' });
  return env;
}
const finalCalls = (env: ReturnType<typeof createTestEnv>) => env.exit.calls.filter((c) => c.method === 'runFinalCheck');
describe('runFinalCheckJob', () => {
  it('pass: prepares the merge worktree, runs the final check with the run fast_test and 1800 s, stores the check row, opens the PR, run done', async () => {
    const env = setup();
    await runFinalCheckJob(env.ctx, 'r-000001');
    expect(env.git.callsOf('prepareMergeWorktree')[0]!.args).toEqual(['r-000001']);
    expect(finalCalls(env)[0]!.args).toEqual(['/work/merge', ['pnpm', 'test'], 1800]);
    expect(env.db.tables.checks).toEqual([expect.objectContaining({ run_id: 'r-000001', task_id: null, session_id: null, attempt: 0, kind: 'final', check_id: 'final', status: 'pass', created_at: T0 })]);
    expect(env.db.tables.events.find((e) => e.kind === 'check.recorded')).toMatchObject({ run_id: 'r-000001', task_id: null, payload: { kind: 'final', check_id: 'final', status: 'pass' } });
    expect(run(env)).toMatchObject({ state: 'done', pr_url: 'https://github.com/acme/app/pull/1', finished_at: T0 });
    expect(env.log.find('final.check')[0]!.fields).toEqual({ run: 'r-000001', status: 'pass' });
  });
  it('scenario 14: a failing final check with rounds left makes a fix task from the last 60 output lines', async () => {
    const env = setup();
    const out = Array.from({ length: 70 }, (_v, i) => `line ${i + 1}`).join('\n');
    env.exit.overrides.runFinalCheck = async () => ({ kind: 'final' as const, check_id: 'final', label: 'Full test suite', status: 'fail' as const, exit_code: 1, duration_ms: 9, output_tail: out });
    await runFinalCheckJob(env.ctx, 'r-000001');
    expect(run(env)).toMatchObject({ state: 'running', fix_rounds: 1 });
    const fix = env.db.tables.tasks.get('r-000001.t2')!;
    expect(fix).toMatchObject({ phase: 'fix', state: 'ready' });
    expect(fix.description).toContain('line 70');
    expect(fix.description).toContain('line 11');
    expect(fix.description).not.toContain('line 10\n');
    expect(env.git.callsOf('createPr').length).toBe(0);
  });
  describe('smoke test (.hive/smoke.json)', () => {
    const SMOKE = '/work/merge/.hive/smoke.json';
    const pass = async () => ({ kind: 'final' as const, check_id: 'final', label: 'Full test suite', status: 'pass' as const, exit_code: 0, duration_ms: 3, output_tail: 'ok' });
    const fail = async () => ({ kind: 'final' as const, check_id: 'final', label: 'Full test suite', status: 'fail' as const, exit_code: 1, duration_ms: 3, output_tail: 'smoke: POST /onboarding returned 403' });
    it('without the file only the full test suite runs', async () => {
      const env = setup();
      await runFinalCheckJob(env.ctx, 'r-000001');
      expect(finalCalls(env).length).toBe(1);
    });
    it('runs after the full test suite passes, is stored as its own check row, and a pass opens the PR', async () => {
      const env = setup();
      env.fs.files.set(SMOKE, JSON.stringify({ argv: ['node', '--test', 'tests/e2e.test.ts'], timeout_s: 120 }));
      await runFinalCheckJob(env.ctx, 'r-000001');
      expect(finalCalls(env).map((c) => c.args)).toEqual([['/work/merge', ['pnpm', 'test'], 1800], ['/work/merge', ['node', '--test', 'tests/e2e.test.ts'], 120]]);
      expect(env.db.tables.checks.map((c) => [c.check_id, c.status])).toEqual([['final', 'pass'], ['smoke', 'pass']]);
      expect(run(env)).toMatchObject({ state: 'done' });
    });
    it('a failing smoke test makes a fix task that must pass both the repository tests and the smoke test', async () => {
      const env = setup();
      env.fs.files.set(SMOKE, JSON.stringify({ argv: ['node', '--test', 'tests/e2e.test.ts'] }));
      let n = 0;
      env.exit.overrides.runFinalCheck = async (...a: unknown[]) => (++n === 1 ? pass() : fail());
      await runFinalCheckJob(env.ctx, 'r-000001');
      expect(run(env)).toMatchObject({ state: 'running', fix_rounds: 1 });
      const fix = env.db.tables.tasks.get('r-000001.t2')!;
      expect(fix.title).toContain('smoke test');
      expect(fix.description).toContain('POST /onboarding returned 403');
      const checks = JSON.parse(fix.contract_json).checks as Array<{ id: string; argv: string[] }>;
      expect(checks.map((c) => c.id)).toEqual(['fast_test', 'smoke']);
      expect(checks[1]!.argv).toEqual(['node', '--test', 'tests/e2e.test.ts']);
      expect(env.git.callsOf('createPr').length).toBe(0);
    });
    it('a file that is not valid fails the run into a fix round with the reason, without running anything', async () => {
      const env = setup();
      env.fs.files.set(SMOKE, '{"argv": "node test"}');
      await runFinalCheckJob(env.ctx, 'r-000001');
      expect(finalCalls(env).length).toBe(1);
      expect(env.db.tables.checks.map((c) => [c.check_id, c.status])).toEqual([['final', 'pass'], ['smoke', 'error']]);
      expect(env.db.tables.tasks.get('r-000001.t2')!.description).toContain('non-empty array');
    });
  });
  it('error and timeout statuses also count as failures; after two fix rounds the run pauses with final_check_failed', async () => {
    const env = setup({ fix_rounds: 2 });
    env.exit.overrides.runFinalCheck = async () => ({ kind: 'final' as const, check_id: 'final', label: 'Full test suite', status: 'timeout' as const, exit_code: null, duration_ms: 1800000, output_tail: 'slow' });
    await runFinalCheckJob(env.ctx, 'r-000001');
    expect(run(env)).toMatchObject({ state: 'paused', pause_reason: 'final_check_failed' });
  });
  it('PR failure: the run stays finishing, the retry waits 30 s and does not run the final check again', async () => {
    const env = setup();
    env.git.failures.createPr = new Error('network');
    await runFinalCheckJob(env.ctx, 'r-000001');
    expect(run(env).state).toBe('finishing');
    expect(env.state.prRetries.get('r-000001')).toEqual({ n: 1, next_mono: env.clock.mono() + 30000 });
    expect(env.log.find('pr.failed')[0]!.fields).toMatchObject({ run: 'r-000001', error: 'network', attempt: 1 });
    await runFinalCheckJob(env.ctx, 'r-000001');
    expect(finalCalls(env).length).toBe(1);
    expect(env.git.callsOf('createPr').length).toBe(1);
    env.clock.advance(30000);
    env.git.failures.createPr = undefined;
    await runFinalCheckJob(env.ctx, 'r-000001');
    expect(finalCalls(env).length).toBe(1);
    expect(run(env)).toMatchObject({ state: 'done', pr_url: 'https://github.com/acme/app/pull/1' });
    expect(env.state.prRetries.has('r-000001')).toBe(false);
  });
  it('after the fifth failure an error event pr_failed is written and the run finishes without a pr_url', async () => {
    const env = setup();
    env.git.failures.createPr = new Error('auth failed');
    for (let i = 0; i < 5; i++) { await runFinalCheckJob(env.ctx, 'r-000001'); env.clock.advance(600000); }
    expect(env.git.callsOf('createPr').length).toBe(5);
    expect(run(env)).toMatchObject({ state: 'done', pr_url: null });
    expect(env.db.tables.events.find((e) => e.kind === 'error')!.payload).toEqual({ code: 'pr_failed', message: 'auth failed', scope: 'run:r-000001' });
  });
  it('the delays follow 30 s, 120 s, 600 s', async () => {
    const env = setup();
    env.git.failures.createPr = new Error('x');
    await runFinalCheckJob(env.ctx, 'r-000001');
    expect(env.state.prRetries.get('r-000001')!.next_mono - env.clock.mono()).toBe(30000);
    env.clock.advance(30000);
    await runFinalCheckJob(env.ctx, 'r-000001');
    expect(env.state.prRetries.get('r-000001')!.next_mono - env.clock.mono()).toBe(120000);
    env.clock.advance(120000);
    await runFinalCheckJob(env.ctx, 'r-000001');
    expect(env.state.prRetries.get('r-000001')!.next_mono - env.clock.mono()).toBe(600000);
  });
  it('a run that is no longer finishing, or cancelled during the check, is left alone', async () => {
    const a = setup({ state: 'cancelled' });
    await runFinalCheckJob(a.ctx, 'r-000001');
    expect(a.git.calls.length).toBe(0);
    const b = setup();
    b.exit.overrides.runFinalCheck = async () => { b.db.tables.runs.get('r-000001')!.state = 'cancelled'; return { kind: 'final' as const, check_id: 'final', label: 'x', status: 'pass' as const, exit_code: 0, duration_ms: 1, output_tail: '' }; };
    await runFinalCheckJob(b.ctx, 'r-000001');
    expect(run(b).state).toBe('cancelled');
  });
});
