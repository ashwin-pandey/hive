import { describe, it, expect } from 'vitest';
import { createFakeTables } from '../../src/testing/fake-tables';
import { createFakeReads } from '../../src/testing/fake-reads';

const row = <T,>(o: object): T => o as unknown as T;
function world() {
  const t = createFakeTables();
  t.runs.set('r-000001', row({ id: 'r-000001', state: 'running', created_at: 5 }));
  t.runs.set('r-000002', row({ id: 'r-000002', state: 'paused', created_at: 3 }));
  t.runs.set('r-000003', row({ id: 'r-000003', state: 'done', created_at: 4 }));
  t.tasks.set('r-000001.t2', row({ id: 'r-000001.t2', run_id: 'r-000001', n: 2, state: 'blocked' }));
  t.tasks.set('r-000001.t1', row({ id: 'r-000001.t1', run_id: 'r-000001', n: 1, state: 'merged' }));
  t.tasks.set('r-000002.t1', row({ id: 'r-000002.t1', run_id: 'r-000002', n: 1, state: 'ready' }));
  t.taskDeps.push({ task_id: 'r-000001.t2', depends_on: 'r-000001.t1' }, { task_id: 'r-000002.t1', depends_on: 'r-000002.t9' } as never);
  t.sessions.set('s_00000002', row({ id: 's_00000002', run_id: 'r-000001', task_id: 'r-000001.t1', profile_id: 'pf_000001', role: 'builder', state: 'closed', exit_reason: 'exited', started_at: 20 }));
  t.sessions.set('s_00000001', row({ id: 's_00000001', run_id: 'r-000001', task_id: 'r-000001.t1', profile_id: 'pf_000001', role: 'builder', state: 'closed', exit_reason: 'spawn_failed', started_at: 10 }));
  t.sessions.set('s_00000003', row({ id: 's_00000003', run_id: 'r-000001', task_id: null, profile_id: 'pf_000003', role: 'planner', state: 'running', exit_reason: null, started_at: 30 }));
  t.sessions.set('s_00000004', row({ id: 's_00000004', run_id: 'r-000001', task_id: 'r-000001.t2', profile_id: 'pf_000002', role: 'qa', state: 'ended', exit_reason: 'exited', started_at: 40 }));
  t.plans.set('r-000001.v1', row({ id: 'r-000001.v1', run_id: 'r-000001', version: 1 }));
  t.plans.set('r-000001.v2', row({ id: 'r-000001.v2', run_id: 'r-000001', version: 2 }));
  t.events.push(row({ id: 1, run_id: 'r-000001' }), row({ id: 2, run_id: 'r-000002' }), row({ id: 3, run_id: 'r-000001' }));
  return { t, r: createFakeReads(t) };
}

describe('createFakeReads', () => {
  it('lists runs by state ordered by created_at, and tasks by n', () => {
    const { r } = world();
    expect(r.listRuns(['running', 'paused']).map((x) => x.id)).toEqual(['r-000002', 'r-000001']);
    expect(r.listTasks('r-000001').map((x) => x.n)).toEqual([1, 2]);
    expect(r.getTask('r-000009')).toBeNull();
    expect(r.getRun('r-000003')!.state).toBe('done');
  });
  it('lists task deps of one run only', () => {
    const { r } = world();
    expect(r.listTaskDeps('r-000001')).toEqual([{ task_id: 'r-000001.t2', depends_on: 'r-000001.t1' }]);
  });
  it('filters sessions and orders them by started_at', () => {
    const { r } = world();
    expect(r.listSessions({ run_id: 'r-000001' }).map((s) => s.id)).toEqual(['s_00000001', 's_00000002', 's_00000003', 's_00000004']);
    expect(r.listSessions({ states: ['ended', 'running'] }).map((s) => s.id)).toEqual(['s_00000003', 's_00000004']);
    expect(r.listSessions({ task_id: 'r-000001.t1', role: 'builder' }).length).toBe(2);
    expect(r.listSessionsForScheduling().length).toBe(4);
    expect(Object.keys(r.listSessionsForScheduling()[0]!).sort()).toEqual(['exit_reason', 'profile_id', 'started_at', 'state']);
  });
  it('counts used sessions without planner and spawn_failed rows', () => {
    const { r } = world();
    expect(r.sessionsUsed('r-000001')).toBe(2);
  });
  it('taskCounts lists every state, countActiveRuns skips terminal runs', () => {
    const { r } = world();
    const c = r.taskCounts('r-000001');
    expect(c.merged).toBe(1);
    expect(c.blocked).toBe(1);
    expect(c.ready).toBe(0);
    expect(Object.keys(c).length).toBe(10);
    expect(r.countActiveRuns()).toBe(2);
  });
  it('returns the latest plan and events after an id', () => {
    const { r } = world();
    expect(r.getLatestPlan('r-000001')!.version).toBe(2);
    expect(r.getLatestPlan('r-000002')).toBeNull();
    expect(r.listPlans('r-000001').map((p) => p.version)).toEqual([1, 2]);
    expect(r.listEventsAfter({ after: 1, limit: 10 }).map((e) => e.id)).toEqual([2, 3]);
    expect(r.listEventsAfter({ after: 0, run_id: 'r-000001', limit: 1 }).map((e) => e.id)).toEqual([1]);
    expect(r.newestEventId()).toBe(3);
  });
  it('pages tasks by n and reports the total', () => {
    const { r } = world();
    const p = r.pageTasks('r-000001', { limit: 1, offset: 1 });
    expect(p.items.map((x) => x.n)).toEqual([2]);
    expect(p.total).toBe(2);
    expect(p.limit).toBe(1);
    expect(p.offset).toBe(1);
  });
  it('getSettings returns a copy', () => {
    const { t, r } = world();
    r.getSettings().global_max_parallel = 99;
    expect(t.settings.global_max_parallel).toBe(4);
  });
  it('newestEventId is 0 with no events', () => {
    expect(createFakeReads(createFakeTables()).newestEventId()).toBe(0);
  });
});
