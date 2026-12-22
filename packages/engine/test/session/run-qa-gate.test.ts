import { describe, it, expect } from 'vitest';
import { createTestEnv } from '../../src/testing/test-env';
import { seedRun, seedTask } from '../../src/testing/seed';
import { runQaGate } from '../../src/run-qa-gate';

const scopeRow = (tail: string, attempt = 0) => ({ run_id: 'r-000001', task_id: 'r-000001.t1', session_id: null, attempt, kind: 'scope', check_id: 'scope', label: 'Scope', status: 'pass', exit_code: null, duration_ms: 1, output_tail: tail, created_at: 1 }) as never;
function setup(entries: Array<{ status: string; path: string }>, tail = 'tip:' + 'f'.repeat(40) + '\nok') {
  const env = createTestEnv();
  seedRun(env.db);
  const task = seedTask(env.db, { n: 1, state: 'qa', attempt: 0 });
  env.db.tx((t) => { t.insertCheckResult(scopeRow(tail)); });
  env.git.results.diffStatusSince = entries;
  return { env, task };
}
describe('runQaGate', () => {
  it('commits the QA work, diffs from the builder tip and passes when only new test files were added', async () => {
    const { env, task } = setup([{ status: 'A', path: 'test/a.test.ts' }, { status: 'A', path: 'src/__tests__/b.ts' }]);
    expect(await runQaGate(env.ctx, task)).toEqual({ ok: true, path: null });
    expect(env.git.callsOf('finalCommit')[0]!.args).toEqual(['r-000001.t1', 'qa: add tests for t1', true]);
    expect(env.git.callsOf('diffStatusSince')[0]!.args).toEqual(['r-000001.t1', 'f'.repeat(40)]);
    expect(env.exit.calls.filter((c) => c.method === 'qaScopeCheck').length).toBe(1);
  });
  it('discards untracked files QA did not list as kept before it commits, and keeps the listed ones', async () => {
    const { env, task } = setup([{ status: 'A', path: 'tests/kept.test.ts' }]);
    env.git.results.discardUntracked = ['tests/probe.test.ts'];
    expect(await runQaGate(env.ctx, task, ['tests/kept.test.ts'])).toEqual({ ok: true, path: null });
    expect(env.git.calls.map((c) => c.method).slice(0, 2)).toEqual(['discardUntracked', 'finalCommit']);
    expect(env.git.callsOf('discardUntracked')[0]!.args).toEqual(['r-000001.t1', ['tests/kept.test.ts']]);
    expect(env.log.find('qa.discarded')[0]!.fields).toEqual({ task: 'r-000001.t1', files: 'tests/probe.test.ts' });
  });
  it('with no kept list every untracked file is discarded', async () => {
    const { env, task } = setup([]);
    await runQaGate(env.ctx, task);
    expect(env.git.callsOf('discardUntracked')[0]!.args).toEqual(['r-000001.t1', []]);
  });
  it('fails with the first offending path: a modified file, or an added non-test file', async () => {
    const a = setup([{ status: 'A', path: 'test/ok.test.ts' }, { status: 'M', path: 'test/existing.test.ts' }]);
    a.env.exit.overrides.qaScopeCheck = () => ({ kind: 'scope', check_id: 'qa_scope', label: 'QA scope', status: 'fail', exit_code: null, duration_ms: 0, output_tail: 'bad' });
    expect(await runQaGate(a.env.ctx, a.task)).toEqual({ ok: false, path: 'test/existing.test.ts' });
    const b = setup([{ status: 'A', path: 'src/new.ts' }]);
    b.env.exit.overrides.qaScopeCheck = () => ({ kind: 'scope', check_id: 'qa_scope', label: 'QA scope', status: 'fail', exit_code: null, duration_ms: 0, output_tail: 'bad' });
    expect(await runQaGate(b.env.ctx, b.task)).toEqual({ ok: false, path: 'src/new.ts' });
  });
  it('without a recorded builder tip the diff cannot be evaluated: ok, no diff call', async () => {
    const { env, task } = setup([{ status: 'M', path: 'src/x.ts' }], 'no tip here');
    expect(await runQaGate(env.ctx, task)).toEqual({ ok: true, path: null });
    expect(env.git.callsOf('diffStatusSince').length).toBe(0);
    expect(env.git.callsOf('finalCommit').length).toBe(1);
  });
  it('after a retry resets the attempt counter, the newest scope row of the attempt wins over the stale one', async () => {
    const env = createTestEnv();
    seedRun(env.db);
    const task = seedTask(env.db, { n: 1, state: 'qa', attempt: 2 });
    env.db.tx((t) => { t.insertCheckResult(scopeRow('tip:' + 'a'.repeat(40), 2)); t.insertCheckResult(scopeRow('tip:' + 'c'.repeat(40), 2)); });
    await runQaGate(env.ctx, task);
    expect(env.git.callsOf('diffStatusSince')[0]!.args[1]).toBe('c'.repeat(40));
  });
  it('uses only the scope row of the current attempt', async () => {
    const env = createTestEnv();
    seedRun(env.db);
    const task = seedTask(env.db, { n: 1, state: 'qa', attempt: 1 });
    env.db.tx((t) => { t.insertCheckResult(scopeRow('tip:' + 'a'.repeat(40), 0)); t.insertCheckResult(scopeRow('tip:' + 'b'.repeat(40), 1)); });
    await runQaGate(env.ctx, task);
    expect(env.git.callsOf('diffStatusSince')[0]!.args[1]).toBe('b'.repeat(40));
  });
});
