import { describe, it, expect } from 'vitest';
import { makeId } from '../../src/util/make-id';

const seq = (values: number[]) => { let i = 0; return { nextInt: () => values[i++ % values.length]! }; };

describe('makeId', () => {
  it('builds prefix plus characters from ID_ALPHABET (rng value 0..5 gives 0..5)', () => {
    expect(makeId('r-', 6, seq([0, 1, 2, 3, 4, 5]), () => false)).toBe('r-012345');
  });
  it('maps the rng value to the alphabet position (31 is z, 10 is a)', () => {
    expect(makeId('s_', 8, seq([10, 31, 10, 31, 10, 31, 10, 31]), () => false)).toBe('s_azazazaz');
  });
  it('retries with the next random values when the id exists', () => {
    const taken = new Set(['r-000000']);
    const id = makeId('r-', 6, seq([0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1]), (x) => taken.has(x));
    expect(id).toBe('r-111111');
  });
  it('throws after 5 collisions', () => {
    expect(() => makeId('r-', 6, seq([0]), () => true)).toThrow(/unique id/);
  });
  it('asks for rng values below 32', () => {
    const seen: number[] = [];
    makeId('a_', 6, { nextInt: (m: number) => { seen.push(m); return 0; } }, () => false);
    expect(seen).toEqual([32, 32, 32, 32, 32, 32]);
  });
});
