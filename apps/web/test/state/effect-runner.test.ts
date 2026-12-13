import { describe, expect, it } from 'vitest';
import { createEffectRunner } from '../../src/state/create-effect-runner';
import { reduce } from '../../src/state/reducer';
import { initialState } from '../../src/state/initial-state';
import type { Action, AppState, PendingFetch, SnapshotPatch } from '../../src/state/types';

const flush = async () => { for (let i = 0; i < 12; i += 1) await Promise.resolve(); };

function setup(pending: PendingFetch[], opts: { maxConcurrent?: number } = {}) {
  let state: AppState = { ...initialState(), pending, lastEventId: 7 };
  const actions: Action[] = [];
  const timers: Array<{ id: number; fn: () => void; ms: number }> = [];
  let nextTimer = 1;
  const cleared: number[] = [];
  const calls: PendingFetch[] = [];
  const waiting: Array<{ key: PendingFetch; resolve: (p: SnapshotPatch) => void; reject: (e: unknown) => void }> = [];
  const runner = createEffectRunner({
    getState: () => state,
    dispatch: (a) => { actions.push(a); state = reduce(state, a); },
    fetchKey: (key) => { calls.push(key); return new Promise<SnapshotPatch>((resolve, reject) => waiting.push({ key, resolve, reject })); },
    setTimer: (fn, ms) => { const id = nextTimer++; timers.push({ id, fn, ms }); return id; },
    clearTimer: (h) => { cleared.push(h as number); const i = timers.findIndex((t) => t.id === h); if (i >= 0) timers.splice(i, 1); },
    ...opts,
  });
  return { runner, actions, timers, cleared, calls, waiting, getState: () => state, setState: (s: AppState) => { state = s; }, fire: () => { const t = timers.shift(); t?.fn(); } };
}
const run = (i: number): PendingFetch => ({ kind: 'run', id: 'r-00000' + i });

describe('createEffectRunner', () => {
  it('does nothing when nothing is pending', () => {
    const h = setup([]);
    h.runner.notify();
    expect(h.timers).toHaveLength(0);
  });
  it('schedules one 300 ms timer and does not stack a second one', () => {
    const h = setup([run(1)]);
    h.runner.notify();
    h.runner.notify();
    expect(h.timers).toHaveLength(1);
    expect(h.timers[0]?.ms).toBe(300);
    expect(h.calls).toHaveLength(0);
  });
  it('fetches after the timer fires, then dispatches snapshot (with the lastEventId at request start) and pending_done', async () => {
    const h = setup([run(1)]);
    h.runner.notify();
    h.fire();
    expect(h.calls).toEqual([run(1)]);
    h.setState({ ...h.getState(), lastEventId: 9 });
    h.waiting[0]?.resolve({ runsTotal: 5 });
    await flush();
    expect(h.actions[0]).toEqual({ type: 'snapshot', patch: { runsTotal: 5 }, startedAtEventId: 7 });
    expect(h.actions[1]).toEqual({ type: 'pending_done', key: run(1) });
    expect(h.getState().pending).toEqual([]);
  });
  it('runs at most 4 requests at once and starts the next one when one finishes', async () => {
    const h = setup([1, 2, 3, 4, 5, 6].map(run));
    h.runner.notify();
    h.fire();
    expect(h.calls).toHaveLength(4);
    h.waiting[0]?.resolve({});
    await flush();
    expect(h.calls).toHaveLength(5);
    h.waiting[1]?.resolve({});
    await flush();
    expect(h.calls).toHaveLength(6);
  });
  it('honours a custom maxConcurrent', () => {
    const h = setup([1, 2, 3].map(run), { maxConcurrent: 1 });
    h.runner.notify();
    h.fire();
    expect(h.calls).toHaveLength(1);
  });
  it('never fetches the same key twice while it is in flight', async () => {
    const h = setup([run(1), run(2)]);
    h.runner.notify();
    h.fire();
    h.runner.notify();
    h.fire();
    expect(h.calls).toHaveLength(2);
    h.waiting[0]?.resolve({});
    await flush();
    expect(h.calls).toHaveLength(2);
  });
  it('on a failed fetch dispatches pending_done only (no snapshot) so the queue cannot loop', async () => {
    const h = setup([run(1)]);
    h.runner.notify();
    h.fire();
    h.waiting[0]?.reject(new Error('boom'));
    await flush();
    expect(h.actions.map((a) => a.type)).toEqual(['pending_done']);
    expect(h.getState().pending).toEqual([]);
  });
  it('dispose clears a scheduled timer and ignores later notifies', () => {
    const h = setup([run(1)]);
    h.runner.notify();
    h.runner.dispose();
    expect(h.cleared).toHaveLength(1);
    h.runner.notify();
    expect(h.timers).toHaveLength(0);
  });
});
