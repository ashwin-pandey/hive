import { describe, it, expect } from 'vitest';
import { createTestEnv } from '../src/testing/test-env';
import { seedRun, seedTask, T0 } from '../src/testing/seed';
import { setWait } from '../src/set-wait';

describe('setWait', () => {
  it('writes the wait fields and one task.wait_changed event when they changed', () => {
    const env = createTestEnv();
    seedRun(env.db);
    const task = seedTask(env.db, { n: 1, state: 'ready' });
    expect(setWait(env.ctx, task, 'waiting_slot', null)).toBe(true);
    expect(env.db.tables.tasks.get('r-000001.t1')).toMatchObject({ state: 'ready', wait_reason: 'waiting_slot', wait_until: null, updated_at: T0 });
    expect(env.db.tables.events).toEqual([expect.objectContaining({ kind: 'task.wait_changed', run_id: 'r-000001', task_id: 'r-000001.t1', session_id: null, payload: { wait_reason: 'waiting_slot', wait_until: null } })]);
    expect(env.log.find('task.wait')[0]!.fields).toEqual({ task: 'r-000001.t1', reason: 'waiting_slot', until: null });
  });
  it('does nothing when reason and until are unchanged', () => {
    const env = createTestEnv();
    seedRun(env.db);
    const task = seedTask(env.db, { n: 1, state: 'qa', wait_reason: 'waiting_qa', wait_until: null });
    expect(setWait(env.ctx, task, 'waiting_qa', null)).toBe(false);
    expect(env.db.tables.events.length).toBe(0);
    expect(env.log.find('task.wait').length).toBe(0);
  });
  it('a changed until counts as a change (quota wait)', () => {
    const env = createTestEnv();
    seedRun(env.db);
    const task = seedTask(env.db, { n: 1, state: 'ready', wait_reason: 'waiting_quota', wait_until: 5000 });
    expect(setWait(env.ctx, task, 'waiting_quota', 9000)).toBe(true);
    expect(env.db.tables.tasks.get('r-000001.t1')!.wait_until).toBe(9000);
  });
  it('only ready and qa tasks can wait; the stored state wins over the stale argument', () => {
    const env = createTestEnv();
    seedRun(env.db);
    const stale = seedTask(env.db, { n: 1, state: 'ready' });
    env.db.tables.tasks.get('r-000001.t1')!.state = 'building';
    expect(setWait(env.ctx, stale, 'waiting_slot', null)).toBe(false);
    expect(env.db.tables.tasks.get('r-000001.t1')!.wait_reason).toBeNull();
    expect(env.db.tables.events.length).toBe(0);
  });
});
