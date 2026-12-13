import { describe, it, expect } from 'vitest';
import { createTestEnv } from '../../src/testing/test-env';
import { seedRun, seedTask } from '../../src/testing/seed';
import { runMergeJob } from '../../src/run-merge-job';

const task = (env: ReturnType<typeof createTestEnv>, n = 1) => env.db.tables.tasks.get(`r-000001.t${n}` as never)!;
const mergeEvent = (env: ReturnType<typeof createTestEnv>) => env.db.tables.events.filter((e) => e.kind === 'merge.result').map((e) => e.payload);
function setup(taskOver: object = {}) {
  const env = createTestEnv();
  seedRun(env.db);
  seedTask(env.db, { n: 1, state: 'merging', ...taskOver });
  return env;
}
describe('runMergeJob', () => {
  it('merged: verifies, applies merge_ok with the sha, writes merge.result ok in the same transaction, cleans up', async () => {
    const env = setup();
    await runMergeJob(env.ctx, 'r-000001');
    expect(env.git.callsOf('mergeTask')[0]!.args).toEqual(['r-000001', 'orch/r-000001/t1', ['pnpm', 'test']]);
    expect(env.git.callsOf('isAncestor')[0]!.args).toEqual(['orch/r-000001/t1', 'orch/r-000001/run', 'r-000001']);
    expect(task(env)).toMatchObject({ state: 'merged', merged_sha: 'd'.repeat(40) });
    expect(mergeEvent(env)).toEqual([{ result: 'ok', merged_sha: 'd'.repeat(40), message: '' }]);
    expect(env.db.tables.events.map((e) => e.kind)).toEqual(['task.state_changed', 'merge.result']);
    expect(env.git.callsOf('deleteTaskBranch').length).toBe(1);
    expect(env.log.find('merge.start')[0]!.fields).toEqual({ run: 'r-000001', task: 'r-000001.t1' });
    expect(env.log.find('merge.result')[0]!.fields).toEqual({ run: 'r-000001', task: 'r-000001.t1', result: 'ok', sha: 'd'.repeat(40) });
  });
  it('scenario 6: red fast test -> merge_red, attempt + 1, failure text with the output tail', async () => {
    const env = setup();
    env.git.results.mergeTask = { kind: 'red', output: 'FAIL src/b.test.ts\nexpected 1 got 2' };
    await runMergeJob(env.ctx, 'r-000001');
    expect(task(env)).toMatchObject({ state: 'ready', attempt: 1, last_failure: 'fast_test failed after merge:\nFAIL src/b.test.ts\nexpected 1 got 2' });
    expect(mergeEvent(env)).toEqual([{ result: 'red', merged_sha: null, message: 'FAIL src/b.test.ts\nexpected 1 got 2' }]);
  });
  it('scenario 5: conflict -> ready with wait_reason merge_conflict, conflict_rounds + 1, message lists up to 10 files', async () => {
    const env = setup();
    env.git.results.mergeTask = { kind: 'conflict', files: Array.from({ length: 12 }, (_v, i) => `f${i + 1}.ts`) };
    await runMergeJob(env.ctx, 'r-000001');
    expect(task(env)).toMatchObject({ state: 'ready', wait_reason: 'merge_conflict', wait_until: null, conflict_rounds: 1, attempt: 0 });
    expect(mergeEvent(env)).toEqual([{ result: 'conflict', merged_sha: null, message: 'conflicts: ' + Array.from({ length: 10 }, (_v, i) => `f${i + 1}.ts`).join(', ') }]);
  });
  it('the third conflict goes to needs_you conflicts_exhausted', async () => {
    const env = setup({ conflict_rounds: 2 });
    env.git.results.mergeTask = { kind: 'conflict', files: ['a.ts'] };
    await runMergeJob(env.ctx, 'r-000001');
    expect(task(env)).toMatchObject({ state: 'needs_you', needs_reason: 'conflicts_exhausted' });
  });
  it('a thrown error or a failed ancestor check is merge_error: the task stays merging with one infra attempt and the job key is held off 10 s', async () => {
    const a = setup();
    a.git.failures.mergeTask = new Error('worktree locked');
    await runMergeJob(a.ctx, 'r-000001');
    expect(task(a)).toMatchObject({ state: 'merging', infra_attempt: 1 });
    expect(mergeEvent(a)).toEqual([{ result: 'error', merged_sha: null, message: 'worktree locked' }]);
    expect(a.state.mergeHold.get('r-000001')).toBe(a.clock.mono() + 10000);
    const b = setup();
    b.git.results.isAncestor = false;
    await runMergeJob(b.ctx, 'r-000001');
    expect(task(b)).toMatchObject({ state: 'merging', infra_attempt: 1 });
    expect(task(b).merged_sha).toBeNull();
  });
  it('the third merge error goes to needs_you infra_exhausted', async () => {
    const env = setup({ infra_attempt: 2 });
    env.git.failures.mergeTask = new Error('x');
    await runMergeJob(env.ctx, 'r-000001');
    expect(task(env)).toMatchObject({ state: 'needs_you', needs_reason: 'infra_exhausted' });
  });
  it('merges the task with the oldest updated_at first, then the smaller n', async () => {
    const env = setup({ updated_at: 1800000000500 });
    seedTask(env.db, { n: 2, state: 'merging', updated_at: 1800000000100 });
    seedTask(env.db, { n: 3, state: 'merging', updated_at: 1800000000100 });
    await runMergeJob(env.ctx, 'r-000001');
    expect(env.git.callsOf('mergeTask')[0]!.args[1]).toBe('orch/r-000001/t2');
    expect(task(env, 2).state).toBe('merged');
  });
  it('a run cancel during the merge: the result is refused, nothing else is written', async () => {
    const env = setup();
    env.git.results.mergeTask = () => { env.db.tables.tasks.get('r-000001.t1')!.state = 'cancelled'; return { kind: 'merged', sha: 'd'.repeat(40) }; };
    await runMergeJob(env.ctx, 'r-000001');
    expect(task(env).state).toBe('cancelled');
    expect(mergeEvent(env)).toEqual([]);
  });
  it('does nothing without a merging task', async () => {
    const env = setup({ state: 'ready' });
    await runMergeJob(env.ctx, 'r-000001');
    expect(env.git.calls.length).toBe(0);
  });
});
