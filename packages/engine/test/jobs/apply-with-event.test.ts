import { describe, it, expect } from 'vitest';
import { createTestEnv } from '../../src/testing/test-env';
import { seedRun, seedTask } from '../../src/testing/seed';
import { applyTaskWithEvent } from '../../src/apply-task-with-event';
import { applyRunWithEvent } from '../../src/apply-run-with-event';

describe('applyTaskWithEvent', () => {
  it('applies the event and the extra write in one transaction, runs posts, logs the transition', async () => {
    const env = createTestEnv();
    seedRun(env.db); seedTask(env.db, { n: 1, state: 'merging' });
    const r = await applyTaskWithEvent(env.ctx, 'r-000001.t1', 'merge_ok', { expected_from: 'merging', params: { merged_sha: 'd'.repeat(40) } }, (t) => {
      t.insertEvent({ run_id: 'r-000001', task_id: 'r-000001.t1', session_id: null, ts: 1, kind: 'merge.result', payload: { result: 'ok', merged_sha: 'd'.repeat(40), message: '' } });
    });
    expect(r).toMatchObject({ applied: true, to: 'merged' });
    expect(env.db.tables.events.map((e) => e.kind)).toEqual(['task.state_changed', 'merge.result']);
    expect(env.git.callsOf('deleteTaskBranch').length).toBe(1);
    expect(env.log.find('task.transition').length).toBe(1);
  });
  it('does not call extra when the apply is refused', async () => {
    const env = createTestEnv();
    seedRun(env.db); seedTask(env.db, { n: 1, state: 'cancelled' });
    let called = 0;
    const r = await applyTaskWithEvent(env.ctx, 'r-000001.t1', 'merge_ok', { expected_from: 'merging' }, () => { called++; });
    expect(r).toEqual({ applied: false, reason: 'cas' });
    expect(called).toBe(0);
    expect(env.db.tables.events.length).toBe(0);
  });
  it('an exception in extra rolls the transition back and is rethrown', async () => {
    const env = createTestEnv();
    seedRun(env.db); seedTask(env.db, { n: 1, state: 'merging' });
    await expect(applyTaskWithEvent(env.ctx, 'r-000001.t1', 'merge_ok', { expected_from: 'merging' }, () => { throw new Error('extra failed'); })).rejects.toThrow('extra failed');
    expect(env.db.tables.tasks.get('r-000001.t1')!.state).toBe('merging');
    expect(env.db.tables.events.length).toBe(0);
  });
});
describe('applyRunWithEvent', () => {
  it('applies the run event with the extra write in the same transaction', async () => {
    const env = createTestEnv();
    seedRun(env.db, { session_budget: 2 }); seedTask(env.db, { n: 1, state: 'qa' });
    const r = await applyRunWithEvent(env.ctx, 'r-000001', 'budget_exhausted', { expected_from: 'running' }, (t) => {
      t.insertEvent({ run_id: 'r-000001', task_id: null, session_id: null, ts: 1, kind: 'budget.exhausted', payload: { session_budget: 2, used: 2 } });
    });
    expect(r).toMatchObject({ applied: true, to: 'paused' });
    expect(env.db.tables.events.map((e) => e.kind)).toEqual(['run.state_changed', 'budget.exhausted']);
    expect(env.log.find('run.transition').length).toBe(1);
  });
  it('refused: extra not called', async () => {
    const env = createTestEnv();
    seedRun(env.db, { state: 'paused', pause_reason: 'user' });
    let called = 0;
    expect(await applyRunWithEvent(env.ctx, 'r-000001', 'budget_exhausted', { expected_from: 'running' }, () => { called++; })).toEqual({ applied: false, reason: 'cas' });
    expect(called).toBe(0);
  });
});
