import { describe, it, expect } from 'vitest';
import { createTestEnv } from '../src/testing/test-env';
import { seedRun, seedTask, seedWorld, T0 } from '../src/testing/seed';
import { beginSession } from '../src/begin-session';

function setup(taskState: 'ready' | 'qa', over = {}) {
  const env = createTestEnv();
  seedWorld(env.db);
  const run = seedRun(env.db);
  const task = seedTask(env.db, { n: 1, state: taskState, ...over });
  return { env, run, task };
}
describe('beginSession (builder)', () => {
  it('moves the task to building, inserts a starting session and returns the handle; no git call yet', () => {
    const { env, run, task } = setup('ready', { wait_reason: 'merge_conflict', guidance: 'Use a smaller change', last_failure: 'old' });
    const h = beginSession(env.ctx, { task, run, role: 'builder', profile_id: 'pf_000001' })!;
    expect(h.session).toMatchObject({ id: 's_01234567', role: 'builder', state: 'starting', task_id: 'r-000001.t1', profile_id: 'pf_000001', attempt: 0, log_path: '/home/orch/logs/r-000001/s_01234567.jsonl' });
    expect(h.kind).toBe('builder');
    expect(h.was_merge_conflict).toBe(true);
    expect(h.task).toMatchObject({ guidance: 'Use a smaller change', last_failure: 'old', state: 'ready' });
    expect(h.profile.id).toBe('pf_000001');
    expect(h.account.id).toBe('a_000001');
    expect(h.run.id).toBe('r-000001');
    expect(env.db.tables.tasks.get('r-000001.t1')).toMatchObject({ state: 'building', wait_reason: null, wait_until: null, guidance: null, last_failure: 'old' });
    expect(env.db.tables.sessions.get('s_01234567')!.state).toBe('starting');
    expect(env.git.calls.length).toBe(0);
    const kinds = env.db.tables.events.map((e) => e.kind);
    expect(kinds).toEqual(['task.wait_changed', 'session.state_changed', 'task.state_changed']);
  });
  it('was_merge_conflict is false for a normal task', () => {
    const { env, run, task } = setup('ready');
    expect(beginSession(env.ctx, { task, run, role: 'builder', profile_id: 'pf_000002' })!.was_merge_conflict).toBe(false);
  });
  it('returns null and changes nothing when the task is no longer ready', () => {
    const { env, run, task } = setup('ready');
    env.db.tables.tasks.get('r-000001.t1')!.state = 'cancelled';
    expect(beginSession(env.ctx, { task, run, role: 'builder', profile_id: 'pf_000001' })).toBeNull();
    expect(env.db.tables.sessions.size).toBe(0);
    expect(env.db.tables.events.length).toBe(0);
  });
  it('returns null for an unknown profile', () => {
    const { env, run, task } = setup('ready');
    expect(beginSession(env.ctx, { task, run, role: 'builder', profile_id: 'pf_999999' })).toBeNull();
    expect(env.db.tables.sessions.size).toBe(0);
  });
});
describe('beginSession (qa and planner)', () => {
  it('qa keeps the task in qa, clears the wait and inserts a qa session with the task attempt', () => {
    const { env, run, task } = setup('qa', { attempt: 1, wait_reason: 'waiting_slot' });
    const h = beginSession(env.ctx, { task, run, role: 'qa', profile_id: 'pf_000002' })!;
    expect(h.kind).toBe('qa');
    expect(h.session).toMatchObject({ role: 'qa', attempt: 1, state: 'starting' });
    expect(env.db.tables.tasks.get('r-000001.t1')).toMatchObject({ state: 'qa', wait_reason: null, wait_until: null, updated_at: T0 });
    expect(env.db.tables.events.map((e) => e.kind)).toEqual(['task.wait_changed', 'session.state_changed']);
  });
  it('qa returns null when the task left qa', () => {
    const { env, run, task } = setup('qa');
    env.db.tables.tasks.get('r-000001.t1')!.state = 'ready';
    expect(beginSession(env.ctx, { task, run, role: 'qa', profile_id: 'pf_000002' })).toBeNull();
    expect(env.db.tables.sessions.size).toBe(0);
  });
  it('planner inserts a session without task, attempt 0, with the given kind (default planner)', () => {
    const env = createTestEnv();
    seedWorld(env.db);
    const run = seedRun(env.db, { state: 'planning' });
    const a = beginSession(env.ctx, { task: null, run, role: 'planner', profile_id: 'pf_000003' })!;
    const b = beginSession(env.ctx, { task: null, run, role: 'planner', profile_id: 'pf_000003', kind: 'plan_review' })!;
    expect(a.kind).toBe('planner');
    expect(b.kind).toBe('plan_review');
    expect(a.task).toBeNull();
    expect(a.session).toMatchObject({ role: 'planner', task_id: null, attempt: 0, state: 'starting' });
    expect(a.was_merge_conflict).toBe(false);
  });
});
