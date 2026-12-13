import { describe, expect, it } from 'vitest';
import { makeEvent } from '../../helpers/make-event';
import { stateFromFixture } from '../../helpers/state-from-fixture';
import { initialState } from '../../../src/state/initial-state';
import { taskStateChanged } from '../../../src/state/rules/task-state-changed';

const TS = '2026-12-13T09:21:00.000Z';
const T2 = 'r-4kx9m2.t2';
const change = (over: Record<string, unknown> = {}, task = T2) =>
  makeEvent({ id: 41, task_id: task, kind: 'task.state_changed', payload: { from: 'building', to: 'checking', event: 'build_done', attempt: 1, infra_attempt: 0, conflict_rounds: 0, format_retries: 0, needs_reason: null, ...over } });

describe('taskStateChanged', () => {
  it('golden: building to checking recomputes the run counts and queues nothing', () => {
    const s = taskStateChanged(stateFromFixture('running'), change());
    expect(s.tasks[T2]?.state).toBe('checking');
    expect(s.runs['r-4kx9m2']?.task_counts).toEqual({ blocked: 2, ready: 0, building: 0, checking: 1, qa: 0, merging: 0, merged: 1, needs_you: 0, skipped: 0, cancelled: 0 });
    expect(s.pending).toEqual([]);
  });
  it('copies the counters and updated_at from the payload', () => {
    const s = taskStateChanged(stateFromFixture('running'), change({ attempt: 2, infra_attempt: 1, conflict_rounds: 1, format_retries: 1 }));
    const t = s.tasks[T2]!;
    expect([t.attempt, t.infra_attempt, t.conflict_rounds, t.format_retries, t.updated_at]).toEqual([2, 1, 1, 1, TS]);
  });
  it('queues run and task refetches for an unknown task and changes nothing else', () => {
    const base = initialState();
    const s = taskStateChanged(base, change());
    expect(s.tasks).toEqual({});
    expect(s.pending).toEqual([{ kind: 'run', id: 'r-4kx9m2' }, { kind: 'task', id: T2 }]);
  });
  it('clears the wait fields unless the new state is ready or qa', () => {
    const base = stateFromFixture('limit-banner');
    expect(base.tasks[T2]?.wait_reason).toBe('limit');
    const toReady = taskStateChanged(base, change({ from: 'ready', to: 'ready', event: 'x' }));
    expect(toReady.tasks[T2]?.wait_reason).toBe('limit');
    const toBuilding = taskStateChanged(base, change({ from: 'ready', to: 'building' }));
    expect(toBuilding.tasks[T2]?.wait_reason).toBeNull();
    expect(toBuilding.tasks[T2]?.wait_until).toBeNull();
  });
  it('sets needs_reason and queues a task refetch on needs_you', () => {
    const s = taskStateChanged(stateFromFixture('running'), change({ to: 'needs_you', needs_reason: 'attempts_exhausted', attempt: 3 }));
    expect(s.tasks[T2]?.needs_reason).toBe('attempts_exhausted');
    expect(s.runs['r-4kx9m2']?.task_counts.needs_you).toBe(1);
    expect(s.pending).toEqual([{ kind: 'task', id: T2 }]);
  });
  it('queues a task refetch on merged (merged_sha comes from the server)', () => {
    const s = taskStateChanged(stateFromFixture('running'), change({ from: 'merging', to: 'merged' }));
    expect(s.pending).toEqual([{ kind: 'task', id: T2 }]);
  });
  it('resets needs_reason to null when leaving needs_you', () => {
    const s = taskStateChanged(stateFromFixture('needs-you'), change({ from: 'needs_you', to: 'ready', needs_reason: null, attempt: 3 }));
    expect(s.tasks[T2]?.needs_reason).toBeNull();
  });
  it('queues a run refetch instead of recounting when the tasks are not all loaded', () => {
    const base = { ...stateFromFixture('running'), tasksLoaded: {} };
    const s = taskStateChanged(base, change());
    expect(s.runs['r-4kx9m2']?.task_counts).toEqual(base.runs['r-4kx9m2']?.task_counts);
    expect(s.pending).toEqual([{ kind: 'run', id: 'r-4kx9m2' }]);
  });
  it('is idempotent and does not mutate its input', () => {
    const base = stateFromFixture('running');
    const once = taskStateChanged(base, change());
    expect(base.tasks[T2]?.state).toBe('building');
    expect(taskStateChanged(once, change()).tasks).toEqual(once.tasks);
  });
});
