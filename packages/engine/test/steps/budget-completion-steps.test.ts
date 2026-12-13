import { describe, it, expect } from 'vitest';
import { createTestEnv } from '../../src/testing/test-env';
import { seedRun, seedTask, seedSession, T0 } from '../../src/testing/seed';
import { budgetStep } from '../../src/budget-step';
import { completionStep } from '../../src/completion-step';

const used = (env: ReturnType<typeof createTestEnv>, n: number) => { for (let i = 0; i < n; i++) seedSession(env.db, { task_id: 'r-000001.t1', state: 'closed', outcome: 'done', exit_reason: 'exited' }); };
describe('budgetStep (scenario 10)', () => {
  it('pauses a run whose budget is used up when a qa task without live session waits, with the budget.exhausted event in the same transaction', async () => {
    const env = createTestEnv();
    seedRun(env.db, { session_budget: 2 }); seedTask(env.db, { n: 1, state: 'qa' }); used(env, 2);
    await budgetStep(env.ctx, T0);
    expect(env.db.tables.runs.get('r-000001')).toMatchObject({ state: 'paused', pause_reason: 'budget' });
    const kinds = env.db.tables.events.map((e) => e.kind);
    expect(kinds).toEqual(expect.arrayContaining(['budget.exhausted', 'run.state_changed']));
    expect(env.db.tables.events.find((e) => e.kind === 'budget.exhausted')).toMatchObject({ run_id: 'r-000001', payload: { session_budget: 2, used: 2 } });
    expect(env.log.find('budget.exhausted')[0]!.fields).toEqual({ run: 'r-000001', used: 2, budget: 2 });
  });
  it('a ready task counts as dispatchable too', async () => {
    const env = createTestEnv();
    seedRun(env.db, { session_budget: 1 }); seedTask(env.db, { n: 1, state: 'ready' }); used(env, 1);
    await budgetStep(env.ctx, T0);
    expect(env.db.tables.runs.get('r-000001')!.state).toBe('paused');
  });
  it('does nothing when budget remains, when nothing is dispatchable, or when the qa task has a live session', async () => {
    const a = createTestEnv();
    seedRun(a.db, { session_budget: 16 }); seedTask(a.db, { n: 1, state: 'ready' }); used(a, 2);
    await budgetStep(a.ctx, T0);
    expect(a.db.tables.runs.get('r-000001')!.state).toBe('running');
    const b = createTestEnv();
    seedRun(b.db, { session_budget: 2 }); seedTask(b.db, { n: 1, state: 'building' }); used(b, 2);
    await budgetStep(b.ctx, T0);
    expect(b.db.tables.runs.get('r-000001')!.state).toBe('running');
    const c = createTestEnv();
    seedRun(c.db, { session_budget: 2 }); seedTask(c.db, { n: 1, state: 'qa' }); used(c, 2);
    c.state.live.set('s_00000077', { id: 's_00000077', run: {} as never, adapter: c.adapter, taskId: 'r-000001.t1', runId: 'r-000001', role: 'qa', buffer: [], flushTimer: null, startedMono: 0 });
    await budgetStep(c.ctx, T0);
    expect(c.db.tables.runs.get('r-000001')!.state).toBe('running');
    expect(c.db.tables.events.length).toBe(0);
  });
  it('only looks at running runs', async () => {
    const env = createTestEnv();
    seedRun(env.db, { state: 'paused', pause_reason: 'user', session_budget: 1 }); seedTask(env.db, { n: 1, state: 'ready' }); used(env, 1);
    await budgetStep(env.ctx, T0);
    expect(env.db.tables.runs.get('r-000001')!.pause_reason).toBe('user');
  });
});
describe('completionStep (15.1)', () => {
  it('all tasks merged -> run finishing', async () => {
    const env = createTestEnv();
    seedRun(env.db); seedTask(env.db, { n: 1, state: 'merged' }); seedTask(env.db, { n: 2, state: 'skipped' });
    await completionStep(env.ctx);
    expect(env.db.tables.runs.get('r-000001')!.state).toBe('finishing');
  });
  it('all tasks terminal but none merged -> run failed', async () => {
    const env = createTestEnv();
    seedRun(env.db); seedTask(env.db, { n: 1, state: 'cancelled' }); seedTask(env.db, { n: 2, state: 'skipped' });
    await completionStep(env.ctx);
    expect(env.db.tables.runs.get('r-000001')).toMatchObject({ state: 'failed', finished_at: T0 });
  });
  it('a needs_you task, no tasks at all, a cancelling run or a paused run keep the run as it is', async () => {
    const a = createTestEnv(); seedRun(a.db); seedTask(a.db, { n: 1, state: 'merged' }); seedTask(a.db, { n: 2, state: 'needs_you' });
    await completionStep(a.ctx);
    expect(a.db.tables.runs.get('r-000001')!.state).toBe('running');
    const b = createTestEnv(); seedRun(b.db);
    await completionStep(b.ctx);
    expect(b.db.tables.runs.get('r-000001')!.state).toBe('running');
    const c = createTestEnv(); seedRun(c.db); seedTask(c.db, { n: 1, state: 'merged' }); c.state.cancelling.add('r-000001');
    await completionStep(c.ctx);
    expect(c.db.tables.runs.get('r-000001')!.state).toBe('running');
    const d = createTestEnv(); seedRun(d.db, { state: 'paused', pause_reason: 'user' }); seedTask(d.db, { n: 1, state: 'merged' });
    await completionStep(d.ctx);
    expect(d.db.tables.runs.get('r-000001')!.state).toBe('paused');
  });
  it('a live session or a job of the run blocks completion', async () => {
    const a = createTestEnv(); seedRun(a.db); seedTask(a.db, { n: 1, state: 'merged' });
    seedSession(a.db, { task_id: 'r-000001.t1', state: 'running' });
    await completionStep(a.ctx);
    expect(a.db.tables.runs.get('r-000001')!.state).toBe('running');
    const b = createTestEnv(); seedRun(b.db); seedTask(b.db, { n: 1, state: 'merged' });
    b.state.jobs.set('merge:r-000001', new Promise(() => undefined));
    await completionStep(b.ctx);
    expect(b.db.tables.runs.get('r-000001')!.state).toBe('running');
    const c = createTestEnv(); seedRun(c.db); seedTask(c.db, { n: 1, state: 'merged' });
    c.state.jobs.set('checks:r-000001.t1', new Promise(() => undefined));
    await completionStep(c.ctx);
    expect(c.db.tables.runs.get('r-000001')!.state).toBe('running');
  });
});
