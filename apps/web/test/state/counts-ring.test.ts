import { describe, expect, it } from 'vitest';
import { computeTaskCounts } from '../../src/state/task-counts';
import { pushRing } from '../../src/state/push-ring';
import { stateFromFixture } from '../helpers/state-from-fixture';
import { makeEvent } from '../helpers/make-event';

const ZERO = { blocked: 0, ready: 0, building: 0, checking: 0, qa: 0, merging: 0, merged: 0, needs_you: 0, skipped: 0, cancelled: 0 };

describe('computeTaskCounts', () => {
  it('counts the tasks of one run by state', () => {
    const s = stateFromFixture('running');
    expect(computeTaskCounts(s.tasks, 'r-4kx9m2')).toEqual({ ...ZERO, merged: 1, building: 1, blocked: 2 });
  });
  it('returns all zeros for a run with no tasks', () => {
    expect(computeTaskCounts({}, 'r-4kx9m2')).toEqual(ZERO);
  });
  it('ignores tasks of other runs', () => {
    const s = stateFromFixture('running');
    expect(computeTaskCounts(s.tasks, 'r-aaaaaa')).toEqual(ZERO);
  });
  it('sees a changed state', () => {
    const s = stateFromFixture('running');
    const t2 = s.tasks['r-4kx9m2.t2']!;
    const tasks = { ...s.tasks, [t2.id]: { ...t2, state: 'needs_you' as const } };
    expect(computeTaskCounts(tasks, 'r-4kx9m2').needs_you).toBe(1);
  });
});

describe('pushRing', () => {
  it('appends and keeps ascending order', () => {
    const a = makeEvent({ id: 1, kind: 'tick.gap' });
    const b = makeEvent({ id: 2, kind: 'tick.gap' });
    expect(pushRing([a], b).map((e) => e.id)).toEqual([1, 2]);
  });
  it('drops the oldest beyond the limit (default 1000)', () => {
    let ring = [] as ReturnType<typeof makeEvent>[];
    for (let i = 1; i <= 1001; i += 1) ring = pushRing(ring, makeEvent({ id: i, kind: 'tick.gap' }));
    expect(ring).toHaveLength(1000);
    expect(ring[0]?.id).toBe(2);
    expect(ring[999]?.id).toBe(1001);
  });
  it('honours an explicit max', () => {
    let ring = [] as ReturnType<typeof makeEvent>[];
    for (let i = 1; i <= 5; i += 1) ring = pushRing(ring, makeEvent({ id: i, kind: 'tick.gap' }), 3);
    expect(ring.map((e) => e.id)).toEqual([3, 4, 5]);
  });
  it('does not mutate the input array', () => {
    const input = [makeEvent({ id: 1, kind: 'tick.gap' })];
    pushRing(input, makeEvent({ id: 2, kind: 'tick.gap' }));
    expect(input).toHaveLength(1);
  });
});
