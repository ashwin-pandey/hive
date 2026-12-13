import { describe, expect, it } from 'vitest';
import { extendDeadlines } from '../../src/scheduler/extend-deadlines';
import type { DeadlineEntry } from '../../src/types';

const deadlines: DeadlineEntry[] = [{ session_id: 's_aaaaaaaa', deadline_mono: 100000 }, { session_id: 's_bbbbbbbb', deadline_mono: 250000 }];
const same = [100000, 250000];
const run = (last_tick_ms: number | null, now_ms: number) => extendDeadlines({ last_tick_ms, now_ms, threshold_ms: 15000, deadlines });
const monos = (r: ReturnType<typeof run>) => r.deadlines.map((d) => d.deadline_mono);

describe('extendDeadlines', () => {
  it('leaves deadlines alone for a small gap', () => {
    const r = run(1000, 2000);
    expect([r.gap_ms, r.extended, monos(r)]).toEqual([1000, false, same]);
  });
  it('does not extend when the gap equals the threshold', () => {
    const r = run(1000, 16000);
    expect([r.gap_ms, r.extended, monos(r)]).toEqual([15000, false, same]);
  });
  it('extends every deadline by the gap when it exceeds the threshold', () => {
    const r = run(1000, 61000);
    expect([r.gap_ms, r.extended, monos(r)]).toEqual([60000, true, [160000, 310000]]);
    expect(r.deadlines.map((d) => d.session_id)).toEqual(['s_aaaaaaaa', 's_bbbbbbbb']);
  });
  it('treats a null last tick as no gap', () => {
    const r = run(null, 61000);
    expect([r.gap_ms, r.extended, monos(r)]).toEqual([0, false, same]);
  });
  it('treats a clock set back as no gap', () => {
    const r = run(61000, 1000);
    expect([r.gap_ms, r.extended, monos(r)]).toEqual([0, false, same]);
  });
  it('does not change the input array', () => {
    run(1000, 61000);
    expect(deadlines[0]?.deadline_mono).toBe(100000);
  });
});
