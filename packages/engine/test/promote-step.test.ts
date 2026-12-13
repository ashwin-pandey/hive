import { describe, it, expect } from 'vitest';
import { createTestEnv } from '../src/testing/test-env';
import { seedRun, seedTask, seedSession, seedDep, T0 } from '../src/testing/seed';
import { readyInput } from '../src/ready-input';
import { promoteStep } from '../src/promote-step';

function world() {
  const env = createTestEnv();
  seedRun(env.db);
  seedTask(env.db, { n: 1, state: 'merged' });
  seedTask(env.db, { n: 2, state: 'blocked' });
  seedTask(env.db, { n: 3, state: 'blocked' });
  seedTask(env.db, { n: 4, state: 'ready' });
  seedDep(env.db, 2, 1); seedDep(env.db, 3, 1); seedDep(env.db, 3, 2);
  return env;
}
describe('readyInput', () => {
  it('collects the tasks and deps of running runs, live sessions and now', () => {
    const env = world();
    seedRun(env.db, { id: 'r-000002', state: 'paused', created_at: T0 + 5 });
    seedTask(env.db, { n: 1, run_id: 'r-000002', state: 'ready' });
    seedSession(env.db, { state: 'running', task_id: 'r-000001.t4' });
    seedSession(env.db, { state: 'ended', task_id: 'r-000001.t3' });
    const i = readyInput(env.ctx, T0 + 7);
    expect(i.now).toBe(T0 + 7);
    expect(i.tasks.map((t) => t.id)).toEqual(['r-000001.t1', 'r-000001.t2', 'r-000001.t3', 'r-000001.t4']);
    expect(i.tasks[0]).toEqual({ id: 'r-000001.t1', run_id: 'r-000001', run_state: 'running', run_created_at: T0, n: 1, state: 'merged', wait_until: null });
    expect(i.deps.length).toBe(3);
    expect(i.sessions).toEqual([{ task_id: 'r-000001.t4', state: 'running' }]);
  });
});
describe('promoteStep (scenario 2)', () => {
  it('promotes blocked tasks whose dependencies are merged, returns the dispatch list, dispatches nothing itself', async () => {
    const env = world();
    const r = await promoteStep(env.ctx, T0);
    expect(r).toEqual({ promote: ['r-000001.t2'], dispatch: [{ task_id: 'r-000001.t4', role: 'builder' }] });
    expect(env.db.tables.tasks.get('r-000001.t2')!.state).toBe('ready');
    expect(env.db.tables.tasks.get('r-000001.t3')!.state).toBe('blocked');
    expect(env.db.tables.tasks.get('r-000001.t4')!.state).toBe('ready');
    expect(env.db.tables.events.filter((e) => e.kind === 'task.state_changed').length).toBe(1);
  });
  it('does nothing when no run is running', async () => {
    const env = createTestEnv();
    seedRun(env.db, { state: 'paused' });
    seedTask(env.db, { n: 1, state: 'blocked' });
    expect(await promoteStep(env.ctx, T0)).toEqual({ promote: [], dispatch: [] });
    expect(env.db.tables.events.length).toBe(0);
  });
});
