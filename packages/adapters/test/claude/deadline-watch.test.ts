import { describe, expect, it } from 'vitest';
import { DeadlineWatch } from '../../src/claude/deadline-watch';

function setup(timeoutMs = 1000) {
  let mono = 100;
  let tickFn: (() => void) | null = null;
  let polls = 0;
  let stops = 0;
  let expired = 0;
  const every = (ms: number, fn: () => void) => { polls = ms; tickFn = fn; return { stop: () => { stops += 1; } }; };
  const w = new DeadlineWatch({ mono: () => mono }, every, timeoutMs, () => { expired += 1; });
  return { w, tick: () => tickFn?.(), setMono: (v: number) => { mono = v; }, polls: () => polls, stops: () => stops, expired: () => expired };
}

describe('DeadlineWatch', () => {
  it('sets the deadline to mono + timeout and polls every 1000 ms', () => {
    const t = setup(5000);
    expect(t.w.getDeadlineMono()).toBe(5100);
    expect(t.polls()).toBe(1000);
  });
  it('does not expire before the deadline', () => {
    const t = setup();
    t.setMono(1099);
    t.tick();
    expect(t.expired()).toBe(0);
  });
  it('expires once at the deadline and stops polling', () => {
    const t = setup();
    t.setMono(1100);
    t.tick();
    t.tick();
    expect(t.expired()).toBe(1);
    expect(t.stops()).toBeGreaterThanOrEqual(1);
  });
  it('setDeadlineMono moves the deadline (a sleep gap extension delays the expiry)', () => {
    const t = setup();
    t.w.setDeadlineMono(t.w.getDeadlineMono() + 500);
    t.setMono(1300);
    t.tick();
    expect(t.expired()).toBe(0);
    t.setMono(1600);
    t.tick();
    expect(t.expired()).toBe(1);
  });
  it('stop() stops the poll and is safe to call twice', () => {
    const t = setup();
    t.w.stop();
    t.w.stop();
    expect(t.stops()).toBeGreaterThanOrEqual(1);
    t.setMono(5000);
    t.tick();
    expect(t.expired()).toBe(0);
  });
});
