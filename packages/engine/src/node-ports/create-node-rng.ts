import { randomInt } from 'node:crypto';
import type { Rng } from '@orch/core/ports';

/** Production Rng backed by node:crypto. */
export function createNodeRng(): Rng {
  return {
    nextInt(maxExclusive: number): number {
      if (!Number.isInteger(maxExclusive) || maxExclusive < 1) {
        throw new RangeError(`nextInt: maxExclusive must be an integer >= 1, got ${maxExclusive}`);
      }
      if (maxExclusive === 1) return 0;
      return randomInt(maxExclusive);
    },
  };
}
