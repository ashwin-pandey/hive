import { describe, it, expect } from 'vitest';
import { createTestEnv } from '../../src/testing/test-env';
import { seedRun, seedTask, seedSession, seedWorld } from '../../src/testing/seed';
import { reconcileSessions, reconcileNumber } from '../../src/reconcile-sessions';

const OURS = { stdout: 'claude -p --output-format stream-json\n' };
const stepLines = (env: ReturnType<typeof createTestEnv>) => env.log.find('reconcile.step').map((l) => l.fields);
describe('reconcileNumber', () => {
  it('maps task and run state to the R-number of the reconcile table', () => {
    expect(reconcileNumber({ role: 'builder', taskState: 'building', runState: 'running', alive: true })).toBe(1);
    expect(reconcileNumber({ role: 'builder', taskState: 'building', runState: 'running', alive: false })).toBe(2);
    expect(reconcileNumber({ role: 'qa', taskState: 'qa', runState: 'running', alive: false })).toBe(8);
    expect(reconcileNumber({ role: 'planner', taskState: null, runState: 'planning', alive: true })).toBe(16);
    expect(reconcileNumber({ role: 'builder', taskState: 'merged', runState: 'running', alive: false })).toBe(15);
    expect(reconcileNumber({ role: 'builder', taskState: 'ready', runState: 'running', alive: true })).toBe(15);
    expect(reconcileNumber({ role: 'builder', taskState: 'cancelled', runState: 'done', alive: false })).toBe(19);
    expect(reconcileNumber({ role: 'planner', taskState: null, runState: 'failed', alive: false })).toBe(19);
  });
});
describe('reconcileSessions (scenario 12)', () => {
  it('reaps every starting or running session: building (alive and dead), qa, planner, and a session of a merged task', async () => {
    const env = createTestEnv({ alivePids: [4242] });
    seedWorld(env.db); seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'building' }); seedTask(env.db, { n: 2, state: 'building' }); seedTask(env.db, { n: 3, state: 'qa' }); seedTask(env.db, { n: 4, state: 'merged' });
    env.exec.on((a) => a[0] === 'ps', OURS);
    seedSession(env.db, { task_id: 'r-000001.t1', state: 'running', pid: 4242 });
    seedSession(env.db, { task_id: 'r-000001.t2', state: 'running', pid: 5555 });
    seedSession(env.db, { task_id: 'r-000001.t3', role: 'qa', profile_id: 'pf_000002', state: 'starting', pid: null });
    seedSession(env.db, { task_id: 'r-000001.t4', state: 'running', pid: 6666 });
    seedSession(env.db, { task_id: 'r-000001.t1', state: 'closed', outcome: 'done', exit_reason: 'exited' });
    await reconcileSessions(env.ctx);
    expect(env.proc.kills).toEqual([{ pid: -4242, signal: 'SIGTERM' }]);
    expect(['s_00000001', 's_00000002', 's_00000003', 's_00000004'].map((id) => env.db.tables.sessions.get(id as never)!.exit_reason)).toEqual(['reaped', 'reaped', 'reaped', 'reaped']);
    expect(env.db.tables.tasks.get('r-000001.t1')!.state).toBe('ready');
    expect(env.db.tables.tasks.get('r-000001.t2')!.state).toBe('ready');
    expect(env.db.tables.tasks.get('r-000001.t3')!.state).toBe('qa');
    expect(env.db.tables.tasks.get('r-000001.t4')!.state).toBe('merged');
    expect([...env.db.tables.sessions.values()].every((s) => s.state === 'closed')).toBe(true);
    expect(stepLines(env)).toEqual([
      { n: 1, task: 'r-000001.t1', session: 's_00000001', action: 'reap' },
      { n: 2, task: 'r-000001.t2', session: 's_00000002', action: 'reap' },
      { n: 8, task: 'r-000001.t3', session: 's_00000003', action: 'reap' },
      { n: 15, task: 'r-000001.t4', session: 's_00000004', action: 'reap' },
    ]);
  });
  it('R16 and R19: a planner session of a planning run and a session of a finished run are reaped and settled without run or task events', async () => {
    const env = createTestEnv();
    seedWorld(env.db); seedRun(env.db, { state: 'planning' }); seedRun(env.db, { id: 'r-000002', state: 'done' });
    seedTask(env.db, { n: 1, run_id: 'r-000002', state: 'merged' });
    seedSession(env.db, { role: 'planner', task_id: null, profile_id: 'pf_000003', state: 'running', pid: null });
    seedSession(env.db, { run_id: 'r-000002', task_id: 'r-000002.t1', state: 'running', pid: null });
    await reconcileSessions(env.ctx);
    expect(env.db.tables.sessions.get('s_00000001')).toMatchObject({ state: 'closed', exit_reason: 'reaped' });
    expect(env.db.tables.sessions.get('s_00000002')).toMatchObject({ state: 'closed', exit_reason: 'reaped' });
    expect(env.db.tables.runs.get('r-000001')!.state).toBe('planning');
    expect(env.db.tables.events.filter((e) => e.kind === 'task.state_changed' || e.kind === 'run.state_changed').length).toBe(0);
    expect(stepLines(env).map((f) => f.n)).toEqual([16, 19]);
  });
  it('does nothing when no session is starting or running', async () => {
    const env = createTestEnv();
    seedRun(env.db); seedTask(env.db, { n: 1 }); seedSession(env.db, { state: 'closed', outcome: 'done', exit_reason: 'exited' });
    await reconcileSessions(env.ctx);
    expect(env.log.find('reconcile.step')).toEqual([]);
  });
});
