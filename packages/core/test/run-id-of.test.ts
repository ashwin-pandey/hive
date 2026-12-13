import { describe, expect, it } from 'vitest';
import { nOf } from '../src/n-of';
import { runIdOf } from '../src/run-id-of';

describe('runIdOf', () => {
  it('returns the run id part of a task id', () => {
    expect(runIdOf('r-4kx9m2.t3')).toBe('r-4kx9m2');
    expect(runIdOf('r-abcdef.t120')).toBe('r-abcdef');
  });

  it('throws for a string that is not a task id', () => {
    expect(() => runIdOf('r-4kx9m2' as never)).toThrow('invalid task id: r-4kx9m2');
    expect(() => runIdOf('r-4kx9m2.t0' as never)).toThrow('invalid task id: r-4kx9m2.t0');
  });
});

describe('nOf', () => {
  it('returns the task number', () => {
    expect(nOf('r-4kx9m2.t3')).toBe(3);
    expect(nOf('r-4kx9m2.t10')).toBe(10);
  });

  it('throws for a string that is not a task id', () => {
    expect(() => nOf('nonsense' as never)).toThrow('invalid task id: nonsense');
  });
});
