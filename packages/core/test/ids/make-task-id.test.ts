import { describe, expect, it } from 'vitest';
import { makePlanId } from '../../src/ids/make-plan-id';
import { makeTaskId } from '../../src/ids/make-task-id';

describe('makeTaskId', () => {
  it('joins run id and task number', () => {
    expect(makeTaskId('r-4kx9m2', 3)).toBe('r-4kx9m2.t3');
    expect(makeTaskId('r-4kx9m2', 12)).toBe('r-4kx9m2.t12');
  });

  it('throws for a number that is not a positive integer', () => {
    expect(() => makeTaskId('r-4kx9m2', 0)).toThrow('invalid task number: 0');
    expect(() => makeTaskId('r-4kx9m2', 1.5)).toThrow('invalid task number: 1.5');
    expect(() => makeTaskId('r-4kx9m2', -2)).toThrow('invalid task number: -2');
  });
});

describe('makePlanId', () => {
  it('joins run id and plan version', () => {
    expect(makePlanId('r-4kx9m2', 1)).toBe('r-4kx9m2.v1');
    expect(makePlanId('r-4kx9m2', 10)).toBe('r-4kx9m2.v10');
  });

  it('throws for a version that is not a positive integer', () => {
    expect(() => makePlanId('r-4kx9m2', 0)).toThrow('invalid plan version: 0');
    expect(() => makePlanId('r-4kx9m2', 2.5)).toThrow('invalid plan version: 2.5');
  });
});
