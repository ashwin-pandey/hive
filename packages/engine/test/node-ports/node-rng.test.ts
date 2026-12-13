import { describe, it, expect } from 'vitest';
import { createNodeRng } from '../../src/node-ports/create-node-rng';

describe('createNodeRng', () => {
  it('nextInt(1) is always 0', () => {
    const r = createNodeRng();
    for (let i = 0; i < 20; i++) expect(r.nextInt(1)).toBe(0);
  });
  it('nextInt(n) is an integer in [0, n) and eventually produces every value', () => {
    const r = createNodeRng();
    const seen = new Set<number>();
    for (let i = 0; i < 500; i++) {
      const v = r.nextInt(5);
      expect(Number.isInteger(v)).toBe(true);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(5);
      seen.add(v);
    }
    expect([...seen].sort()).toEqual([0, 1, 2, 3, 4]);
  });
  it('rejects a non-positive or non-integer bound', () => {
    const r = createNodeRng();
    expect(() => r.nextInt(0)).toThrow();
    expect(() => r.nextInt(1.5)).toThrow();
  });
});
