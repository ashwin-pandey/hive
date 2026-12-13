import { describe, expect, it } from 'vitest';
import { reduce } from '../../src/state/reducer';
import { initialState } from '../../src/state/initial-state';
import { makeEvent } from '../helpers/make-event';
import { stateFromFixture } from '../helpers/state-from-fixture';

const T2 = 'r-4kx9m2.t2';
const ev41 = makeEvent({ id: 41, task_id: T2, ts: '2026-12-13T09:21:00.000Z', kind: 'task.state_changed', payload: { from: 'building', to: 'checking', event: 'build_done', attempt: 1, infra_attempt: 0, conflict_rounds: 0, format_retries: 0, needs_reason: null } });
const ev42 = makeEvent({ id: 42, run_id: null, ts: '2026-12-13T09:22:00.000Z', kind: 'limit.hit', payload: { account_id: 'a_4kx9m2', resets_at: 1797120000000 } });

describe('reduce: simple actions', () => {
  it('reset returns the initial state', () => {
    expect(reduce(stateFromFixture('running'), { type: 'reset' })).toEqual(initialState());
  });
  it('conn sets the connection value only', () => {
    const base = stateFromFixture('running');
    const s = reduce(base, { type: 'conn', conn: 'reconnecting' });
    expect(s.conn).toBe('reconnecting');
    expect(s.runs).toBe(base.runs);
  });
  it('pending_done removes the matching key only', () => {
    const base = { ...initialState(), pending: [{ kind: 'run' as const, id: 'r-4kx9m2' }, { kind: 'accounts' as const }, { kind: 'run' as const, id: 'r-aaaaaa' }] };
    const s = reduce(base, { type: 'pending_done', key: { kind: 'run', id: 'r-4kx9m2' } });
    expect(s.pending).toEqual([{ kind: 'accounts' }, { kind: 'run', id: 'r-aaaaaa' }]);
    expect(reduce(s, { type: 'pending_done', key: { kind: 'accounts' } }).pending).toEqual([{ kind: 'run', id: 'r-aaaaaa' }]);
  });
  it('pending_done for a key that is not pending changes nothing', () => {
    const base = initialState();
    expect(reduce(base, { type: 'pending_done', key: { kind: 'accounts' } }).pending).toEqual([]);
  });
});

describe('reduce: event', () => {
  it('golden: task.state_changed updates the task, the counts and lastEventId', () => {
    const s = reduce(stateFromFixture('running'), { type: 'event', event: ev41 });
    expect(s.tasks[T2]?.state).toBe('checking');
    expect(s.lastEventId).toBe(41);
    expect(s.runs['r-4kx9m2']?.task_counts).toEqual({ blocked: 2, ready: 0, building: 0, checking: 1, qa: 0, merging: 0, merged: 1, needs_you: 0, skipped: 0, cancelled: 0 });
    expect(s.pending).toEqual([]);
    expect(s.ring.map((e) => e.id)).toEqual([41]);
  });
  it('golden: applying the same event again returns the identical state object', () => {
    const once = reduce(stateFromFixture('running'), { type: 'event', event: ev41 });
    expect(reduce(once, { type: 'event', event: ev41 })).toBe(once);
  });
  it('golden: limit.hit sets limit_until through msToIso', () => {
    const s = reduce(reduce(stateFromFixture('running'), { type: 'event', event: ev41 }), { type: 'event', event: ev42 });
    expect(s.accounts['a_4kx9m2']?.limit_until).toBe('2026-12-13T00:00:00.000Z');
    expect(s.lastEventId).toBe(42);
  });
  it('ignores an older id', () => {
    const base = stateFromFixture('running');
    expect(reduce(base, { type: 'event', event: makeEvent({ id: 40, kind: 'tick.gap', payload: { gap_ms: 1, extended: false } }) })).toBe(base);
  });
  it('records an event even when no rule applies, so lastEventId advances', () => {
    const s = reduce(stateFromFixture('running'), { type: 'event', event: makeEvent({ id: 45, kind: 'check.recorded', task_id: T2, payload: {} }) });
    expect(s.lastEventId).toBe(45);
    expect(s.ring).toHaveLength(1);
  });
  it('keeps at most 1000 events in the ring', () => {
    let s = initialState();
    for (let i = 1; i <= 1005; i += 1) s = reduce(s, { type: 'event', event: makeEvent({ id: i, kind: 'tick.gap', payload: { gap_ms: i, extended: false } }) });
    expect(s.ring).toHaveLength(1000);
    expect(s.ring[0]?.id).toBe(6);
    expect(s.lastEventId).toBe(1005);
  });
});

describe('reduce: snapshot', () => {
  it('merges the patch and replays ring events newer than startedAtEventId', () => {
    let s = reduce(stateFromFixture('running'), { type: 'event', event: ev41 });
    const stale = { ...stateFromFixture('running').tasks[T2]! };
    s = reduce(s, { type: 'snapshot', patch: { tasks: { [T2]: stale } }, startedAtEventId: 40 });
    expect(s.tasks[T2]?.state).toBe('checking');
    expect(s.lastEventId).toBe(41);
  });
  it('after reset, a snapshot sets lastEventId to the newest id', () => {
    const s = reduce(reduce(stateFromFixture('running'), { type: 'reset' }), { type: 'snapshot', patch: { runsTotal: 1 }, startedAtEventId: 40 });
    expect(s.lastEventId).toBe(40);
    expect(s.runsTotal).toBe(1);
  });
});
