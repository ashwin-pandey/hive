import { describe, expect, it } from 'vitest';
import { generateId } from '../../src/scheduler/generate-id';

// Rng that returns 0,1,2,3,4,5,31,10,11,12 cyclically and records every maxExclusive it receives.
function makeRng() {
  const seq = [0, 1, 2, 3, 4, 5, 31, 10, 11, 12];
  const seen: number[] = [];
  let i = 0;
  return {
    seen,
    nextInt(maxExclusive: number): number {
      seen.push(maxExclusive);
      const v = seq[i % seq.length] as number;
      i += 1;
      return v;
    },
  };
}

describe('generateId', () => {
  it('builds a run id from the first six values', () => {
    expect(generateId('r-', 6, makeRng())).toBe('r-012345');
  });

  it('continues the sequence across calls and wraps around (session id)', () => {
    const rng = makeRng();
    expect(generateId('r-', 6, rng)).toBe('r-012345');
    expect(generateId('s_', 8, rng)).toBe('s_zabc0123');
  });

  it('asks the Rng for integers below 32 only', () => {
    const rng = makeRng();
    generateId('a_', 6, rng);
    expect(rng.seen).toEqual([32, 32, 32, 32, 32, 32]);
  });

  it('returns only the prefix when length is 0 and never calls the Rng', () => {
    const rng = makeRng();
    expect(generateId('pf_', 0, rng)).toBe('pf_');
    expect(rng.seen).toEqual([]);
  });

  it('maps value 31 to the last alphabet character z', () => {
    const rng = { nextInt: () => 31 };
    expect(generateId('x-', 3, rng)).toBe('x-zzz');
  });
});
