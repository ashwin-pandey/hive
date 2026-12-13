import { describe, expect, it } from 'vitest';
import { readyTasks } from '../../src/scheduler/ready-tasks';
import type { ReadyInputTask, RunId, TaskDep } from '../../src/types';

const R = 'r-4kx9m2';
type St = ReadyInputTask['state'];
const t = (n: number, state: St, o: Partial<ReadyInputTask> = {}): ReadyInputTask => ({
  id: `${R}.t${n}`, run_id: R, run_state: 'running', run_created_at: 1000, n, state, wait_until: null, ...o,
});
const dep = (a: number, b: number, run: RunId = R): TaskDep => ({ task_id: `${run}.t${a}`, depends_on: `${run}.t${b}` });

describe('readyTasks', () => {
  it('promotes a blocked task whose dependency is merged and dispatches the ready one', () => {
    const out = readyTasks({
      tasks: [t(1, 'merged'), t(2, 'blocked'), t(3, 'blocked'), t(4, 'ready')],
      deps: [dep(2, 1), dep(3, 1), dep(3, 2)], sessions: [], now: 5000,
    });
    expect(out).toEqual({ promote: [`${R}.t2`], dispatch: [{ task_id: `${R}.t4`, role: 'builder' }] });
  });

  it('treats a skipped dependency as satisfied', () => {
    const out = readyTasks({ tasks: [t(1, 'skipped'), t(2, 'blocked')], deps: [dep(2, 1)], sessions: [], now: 5000 });
    expect(out).toEqual({ promote: [`${R}.t2`], dispatch: [] });
  });

  it('holds back a waiting task and a qa task that already has a live session', () => {
    const out = readyTasks({
      tasks: [t(1, 'ready', { wait_until: 9000 }), t(2, 'qa'), t(3, 'qa'), t(4, 'ready')],
      deps: [], sessions: [{ task_id: `${R}.t3`, state: 'running' }], now: 5000,
    });
    expect(out).toEqual({
      promote: [],
      dispatch: [{ task_id: `${R}.t2`, role: 'qa' }, { task_id: `${R}.t4`, role: 'builder' }],
    });
  });

  it('dispatches when wait_until equals now, and a newly promoted task is not dispatched', () => {
    const out = readyTasks({
      tasks: [t(1, 'ready', { wait_until: 9000 }), t(2, 'blocked')], deps: [dep(2, 1)], sessions: [], now: 9000,
    });
    expect(out).toEqual({ promote: [], dispatch: [{ task_id: `${R}.t1`, role: 'builder' }] });
  });

  it('returns nothing for a run that is not running', () => {
    const out = readyTasks({
      tasks: [t(1, 'ready', { run_state: 'paused' }), t(2, 'blocked', { run_state: 'paused' })],
      deps: [dep(2, 1)], sessions: [], now: 5000,
    });
    expect(out).toEqual({ promote: [], dispatch: [] });
  });

  it('does not promote a task whose dependency task is absent', () => {
    const out = readyTasks({ tasks: [t(2, 'blocked')], deps: [dep(2, 1)], sessions: [], now: 5000 });
    expect(out).toEqual({ promote: [], dispatch: [] });
  });

  it('promotes a blocked task that has no dependency rows', () => {
    const out = readyTasks({ tasks: [t(1, 'blocked')], deps: [], sessions: [], now: 5000 });
    expect(out).toEqual({ promote: [`${R}.t1`], dispatch: [] });
  });

  it('orders by run creation time, then run id, then n', () => {
    const A = 'r-aaaaaa';
    const out = readyTasks({
      tasks: [
        { ...t(1, 'ready'), id: `${A}.t1`, run_id: A, run_created_at: 2000 },
        t(2, 'ready'),
        t(1, 'ready'),
      ],
      deps: [], sessions: [], now: 5000,
    });
    expect(out.dispatch.map((d) => d.task_id)).toEqual([`${R}.t1`, `${R}.t2`, `${A}.t1`]);
    expect(out.dispatch.every((d) => d.role === 'builder')).toBe(true);
  });

  it('breaks a creation-time tie by run id string order', () => {
    const A = 'r-aaaaaa';
    const out = readyTasks({
      tasks: [t(1, 'ready'), { ...t(1, 'ready'), id: `${A}.t1`, run_id: A }],
      deps: [], sessions: [], now: 5000,
    });
    expect(out.dispatch.map((d) => d.task_id)).toEqual([`${R}.t1`, `${A}.t1`]);
  });

  it('lets a qa task through when its only session has ended or closed', () => {
    const out = readyTasks({
      tasks: [t(1, 'qa')], deps: [],
      sessions: [{ task_id: `${R}.t1`, state: 'ended' }, { task_id: `${R}.t1`, state: 'closed' }], now: 5000,
    });
    expect(out.dispatch).toEqual([{ task_id: `${R}.t1`, role: 'qa' }]);
  });

  it('blocks a qa task whose session is starting', () => {
    const out = readyTasks({ tasks: [t(1, 'qa')], deps: [], sessions: [{ task_id: `${R}.t1`, state: 'starting' }], now: 5000 });
    expect(out.dispatch).toEqual([]);
  });
});
