import { describe, it, expect } from 'vitest';
import { createTestEnv } from '../../src/testing/test-env';
import { makeEffectCtx } from '../../src/testing/make-effect-ctx';
import { seedRun, seedTask, seedSession } from '../../src/testing/seed';
import { killTaskSession } from '../../src/effects/kill-task-session';
import { cancelAllTasks } from '../../src/effects/cancel-all-tasks';
import { killAllSessions } from '../../src/effects/kill-all-sessions';

describe('killTaskSession', () => {
  it.each([['cancel', 'kill_cancel'], ['skip', 'kill_skip'], ['run_cancel', 'kill_run_cancel']])('task event %s fires session event %s for the live session', (taskEvent, sessionEvent) => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'building' });
    seedSession(env.db, { state: 'running' });
    env.db.tx((t) => { killTaskSession(makeEffectCtx(env, t, { event: taskEvent })); });
    expect(env.nested).toEqual([{ kind: 'session', id: 's_00000001', event: sessionEvent, expected_from: 'running', params: undefined, later: false }]);
  });
  it('also handles a starting session, ignores ended and closed ones, and does nothing without a session', () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'building' });
    seedSession(env.db, { state: 'closed' });
    seedSession(env.db, { state: 'ended' });
    env.db.tx((t) => { killTaskSession(makeEffectCtx(env, t, { event: 'cancel' })); });
    expect(env.nested).toEqual([]);
    seedSession(env.db, { state: 'starting' });
    env.db.tx((t) => { killTaskSession(makeEffectCtx(env, t, { event: 'cancel' })); });
    expect(env.nested.map((n) => [n.id, n.expected_from])).toEqual([['s_00000003', 'starting']]);
  });
  it('adopts the nested post closures (the cancel of the process is queued by kill_process_group)', () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'building' });
    seedSession(env.db, { state: 'running' });
    const fn = async () => undefined;
    env.db.tx((t) => {
      const ec = makeEffectCtx(env, t, { event: 'cancel' });
      ec.apply = { ...ec.apply, session: () => ({ applied: true, from: 'running', to: 'ended', post: [fn] }) };
      killTaskSession(ec);
      expect(ec.post).toEqual([fn]);
    });
  });
});
describe('cancelAllTasks', () => {
  it('fires run_cancel for every non-terminal task in n order with its own state as expected_from', () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 3, state: 'needs_you' });
    seedTask(env.db, { n: 1, state: 'building' });
    seedTask(env.db, { n: 2, state: 'merging' });
    seedTask(env.db, { n: 4, state: 'merged' });
    seedTask(env.db, { n: 5, state: 'skipped' });
    seedTask(env.db, { n: 6, state: 'cancelled' });
    seedTask(env.db, { n: 7, state: 'blocked' });
    env.db.tx((t) => { cancelAllTasks(makeEffectCtx(env, t, { machine: 'run' })); });
    expect(env.nested.map((n) => [n.kind, n.id, n.event, n.expected_from])).toEqual([
      ['task', 'r-000001.t1', 'run_cancel', 'building'], ['task', 'r-000001.t2', 'run_cancel', 'merging'], ['task', 'r-000001.t3', 'run_cancel', 'needs_you'], ['task', 'r-000001.t7', 'run_cancel', 'blocked'],
    ]);
  });
  it('does nothing when the run has no tasks and adopts nested post closures', () => {
    const env = createTestEnv();
    seedRun(env.db);
    env.db.tx((t) => { cancelAllTasks(makeEffectCtx(env, t, { machine: 'run' })); });
    expect(env.nested).toEqual([]);
    seedTask(env.db, { n: 1, state: 'ready' });
    const fn = async () => undefined;
    env.db.tx((t) => {
      const ec = makeEffectCtx(env, t, { machine: 'run' });
      ec.apply = { ...ec.apply, task: () => ({ applied: true, from: 'ready', to: 'cancelled', post: [fn] }) };
      cancelAllTasks(ec);
      expect(ec.post).toEqual([fn]);
    });
  });
});
describe('killAllSessions', () => {
  it('fires kill_run_cancel for every starting or running session of the run', () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedRun(env.db, { id: 'r-000002' });
    seedTask(env.db, { n: 1, state: 'building' });
    seedSession(env.db, { state: 'running' });
    seedSession(env.db, { state: 'starting', task_id: null, role: 'planner' });
    seedSession(env.db, { state: 'ended' });
    seedSession(env.db, { state: 'running', run_id: 'r-000002', task_id: null });
    env.db.tx((t) => { killAllSessions(makeEffectCtx(env, t, { machine: 'run' })); });
    expect(env.nested.map((n) => [n.id, n.event, n.expected_from])).toEqual([['s_00000001', 'kill_run_cancel', 'running'], ['s_00000002', 'kill_run_cancel', 'starting']]);
  });
});
