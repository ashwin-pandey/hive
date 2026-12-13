import type { Rng } from '@orch/core/ports';

/** Deterministic counting random source: nextInt(max) returns counter % max, then the counter increments. */
export function createFakeRng(start: number = 0): Rng {
  let counter = start;
  return {
    nextInt(maxExclusive: number): number {
      const value = counter % maxExclusive;
      counter += 1;
      return value;
    },
  };
}
