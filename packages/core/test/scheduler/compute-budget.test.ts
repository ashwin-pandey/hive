import { describe, expect, it } from 'vitest';
import { computeBudget } from '../../src/scheduler/compute-budget';

describe('computeBudget', () => {
  it('uses base 10 and 3 per task by default', () => {
    expect(computeBudget(5)).toBe(25);
  });
  it('returns the base for zero tasks', () => {
    expect(computeBudget(0)).toBe(10);
  });
  it('accepts a custom base and per-task value', () => {
    expect(computeBudget(4, 2, 5)).toBe(22);
  });
  it('accepts a custom base with the default per-task value', () => {
    expect(computeBudget(2, 0)).toBe(6);
  });
});
