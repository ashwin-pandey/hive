import type { Clock } from '@orch/core/ports';

export const FAKE_T0 = 1800000000000;

export interface FakeClock extends Clock {
  advance(ms: number): void;
  setNow(ms: number): void;
}

/** Deterministic clock: wall time starts at `startMs`, monotonic time starts at 0. */
export function createFakeClock(startMs: number = FAKE_T0): FakeClock {
  let wall = startMs;
  let mono = 0;
  return {
    now: () => wall,
    mono: () => mono,
    advance(ms: number): void {
      wall += ms;
      mono += ms;
    },
    setNow(ms: number): void {
      wall = ms;
    },
  };
}
