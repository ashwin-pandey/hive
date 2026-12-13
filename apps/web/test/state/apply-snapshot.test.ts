import { describe, expect, it } from 'vitest';
import { applySnapshot } from '../../src/state/apply-snapshot';
import { initialState } from '../../src/state/initial-state';
import { makeEvent } from '../helpers/make-event';
import { stateFromFixture } from '../helpers/state-from-fixture';
import type { Action } from '../../src/state/types';

type Snap = Extract<Action, { type: 'snapshot' }>;
const T2 = 'r-4kx9m2.t2';

describe('applySnapshot', () => {
  it('merges record keys one entry at a time and keeps the other entries', () => {
    const base = stateFromFixture('running');
    const other = { ...base.runs['r-4kx9m2']!, id: 'r-aaaaaa' };
    const s = applySnapshot(base, { type: 'snapshot', patch: { runs: { 'r-aaaaaa': other } }, startedAtEventId: 40 } as Snap);
    expect(Object.keys(s.runs).sort()).toEqual(['r-4kx9m2', 'r-aaaaaa']);
  });
  it('replaces runOrder, runsTotal, settings and github when present', () => {
    const base = stateFromFixture('running');
    const s = applySnapshot(base, { type: 'snapshot', patch: { runOrder: ['r-aaaaaa'], runsTotal: 7, settings: null, github: null }, startedAtEventId: 40 });
    expect(s.runOrder).toEqual(['r-aaaaaa']);
    expect(s.runsTotal).toBe(7);
    expect(s.settings).toBeNull();
    expect(s.github).toBeNull();
  });
  it('leaves keys that are absent from the patch alone', () => {
    const base = stateFromFixture('running');
    const s = applySnapshot(base, { type: 'snapshot', patch: { runsTotal: 3 }, startedAtEventId: 40 });
    expect(s.runOrder).toEqual(base.runOrder);
    expect(s.settings).toBe(base.settings);
  });
  it('raises lastEventId to startedAtEventId but never lowers it', () => {
    expect(applySnapshot(initialState(), { type: 'snapshot', patch: {}, startedAtEventId: 12 }).lastEventId).toBe(12);
    const base = stateFromFixture('running');
    expect(applySnapshot(base, { type: 'snapshot', patch: {}, startedAtEventId: 10 }).lastEventId).toBe(40);
  });
  it('re-applies ring events newer than startedAtEventId on top of the patch', () => {
    const base = stateFromFixture('running');
    const ev41 = makeEvent({ id: 41, task_id: T2, kind: 'task.state_changed', payload: { from: 'building', to: 'checking', event: 'e', attempt: 1, infra_attempt: 0, conflict_rounds: 0, format_retries: 0, needs_reason: null } });
    const withRing = { ...base, lastEventId: 41, ring: [ev41], tasks: { ...base.tasks, [T2]: { ...base.tasks[T2]!, state: 'checking' as const } } };
    const stale = { ...base.tasks[T2]!, state: 'building' as const };
    const s = applySnapshot(withRing, { type: 'snapshot', patch: { tasks: { [T2]: stale } }, startedAtEventId: 40 });
    expect(s.tasks[T2]?.state).toBe('checking');
    expect(s.lastEventId).toBe(41);
    expect(s.ring).toBe(withRing.ring);
  });
  it('does not replay ring events at or below startedAtEventId', () => {
    const base = stateFromFixture('running');
    const ev40 = makeEvent({ id: 40, task_id: T2, kind: 'task.state_changed', payload: { from: 'building', to: 'checking', event: 'e', attempt: 1, infra_attempt: 0, conflict_rounds: 0, format_retries: 0, needs_reason: null } });
    const withRing = { ...base, ring: [ev40] };
    const fresh = { ...base.tasks[T2]!, state: 'building' as const };
    const s = applySnapshot(withRing, { type: 'snapshot', patch: { tasks: { [T2]: fresh } }, startedAtEventId: 40 });
    expect(s.tasks[T2]?.state).toBe('building');
  });
  it('replays several events in ring order', () => {
    const base = stateFromFixture('running');
    const mk = (id: number, to: string) => makeEvent({ id, task_id: T2, kind: 'task.state_changed', payload: { from: 'x', to, event: 'e', attempt: 1, infra_attempt: 0, conflict_rounds: 0, format_retries: 0, needs_reason: null } });
    const s = applySnapshot({ ...base, lastEventId: 43, ring: [mk(41, 'checking'), mk(42, 'qa'), mk(43, 'merging')] }, { type: 'snapshot', patch: {}, startedAtEventId: 40 });
    expect(s.tasks[T2]?.state).toBe('merging');
  });
});
