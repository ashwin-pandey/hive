import { describe, expect, it } from 'vitest';
import { makeEvent } from '../../helpers/make-event';
import { stateFromFixture } from '../../helpers/state-from-fixture';
import { initialState } from '../../../src/state/initial-state';
import { memoryNoteAdded } from '../../../src/state/rules/memory-note-added';
import { errorEvent } from '../../../src/state/rules/error-event';
import { tickGap } from '../../../src/state/rules/tick-gap';

const TS = '2026-12-13T09:21:00.000Z';

describe('memoryNoteAdded', () => {
  const ev = (seq: number) => makeEvent({ task_id: 'r-4kx9m2.t2', session_id: 's_k3m9q2xa', kind: 'memory.note_added', payload: { seq, text: 'note ' + seq } });
  it('appends a note to a loaded run', () => {
    const s = memoryNoteAdded(stateFromFixture('running'), ev(2));
    expect(s.memory['r-4kx9m2']?.[1]).toEqual({ seq: 2, session_id: 's_k3m9q2xa', task_id: 'r-4kx9m2.t2', text: 'note 2', created_at: TS });
    expect(s.memory['r-4kx9m2']).toHaveLength(2);
  });
  it('ignores a seq that is already stored', () => {
    const base = stateFromFixture('running');
    expect(memoryNoteAdded(base, ev(1))).toBe(base);
  });
  it('ignores a run whose memory is not loaded', () => {
    const base = initialState();
    expect(memoryNoteAdded(base, ev(2))).toBe(base);
  });
  it('keeps seq ascending and only the last 200 notes', () => {
    const base = stateFromFixture('running');
    const notes = Array.from({ length: 200 }, (_, i) => ({ seq: i + 1, session_id: 's_p1a2b3cd', task_id: null, text: 't', created_at: TS }));
    const full = { ...base, memory: { 'r-4kx9m2': notes } };
    const s = memoryNoteAdded(full, ev(201));
    expect(s.memory['r-4kx9m2']).toHaveLength(200);
    expect(s.memory['r-4kx9m2']?.[0]?.seq).toBe(2);
    expect(s.memory['r-4kx9m2']?.[199]?.seq).toBe(201);
  });
});

describe('errorEvent', () => {
  const ev = (id: number) => makeEvent({ id, kind: 'error', payload: { code: 'x', message: 'm' + id, scope: 'engine' } });
  it('prepends a notice', () => {
    const s = errorEvent(initialState(), ev(3));
    expect(s.notices).toEqual([{ id: 3, text: 'm3', run_id: 'r-4kx9m2' }]);
  });
  it('puts the newest first and keeps 20', () => {
    let s = initialState();
    for (let i = 1; i <= 25; i += 1) s = errorEvent(s, ev(i));
    expect(s.notices).toHaveLength(20);
    expect(s.notices[0]?.id).toBe(25);
    expect(s.notices[19]?.id).toBe(6);
  });
  it('keeps a null run_id', () => {
    const s = errorEvent(initialState(), makeEvent({ id: 9, run_id: null, kind: 'error', payload: { code: 'x', message: 'boom', scope: 'engine' } }));
    expect(s.notices[0]?.run_id).toBeNull();
  });
});

describe('tickGap', () => {
  it('stores the gap and the event time', () => {
    const s = tickGap(initialState(), makeEvent({ kind: 'tick.gap', payload: { gap_ms: 20000, extended: true } }));
    expect(s.lastTickGap).toEqual({ gap_ms: 20000, ts: TS });
  });
  it('changes nothing else', () => {
    const base = stateFromFixture('running');
    const s = tickGap(base, makeEvent({ kind: 'tick.gap', payload: { gap_ms: 1, extended: false } }));
    expect({ ...s, lastTickGap: null }).toEqual(base);
  });
});
