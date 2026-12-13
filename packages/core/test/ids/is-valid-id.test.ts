import { describe, expect, it } from 'vitest';
import { isValidId } from '../../src/ids/is-valid-id';

describe('isValidId', () => {
  it.each([
    ['run', 'r-4kx9m2'],
    ['task', 'r-4kx9m2.t3'],
    ['task', 'r-4kx9m2.t12'],
    ['session', 's_k3m9q2xa'],
    ['account', 'a_4kx9m2'],
    ['profile', 'pf_7bq2zc'],
    ['plan', 'r-4kx9m2.v1'],
  ] as const)('accepts %s id', (kind, value) => {
    expect(isValidId(kind, value)).toBe(true);
  });

  it.each([
    ['run', 'r-4kx9mi'], // i is not in the alphabet
    ['run', 'r-4kx9m'], // too short
    ['run', 'r-4kx9m22'], // too long
    ['run', 'R-4kx9m2'], // upper case
    ['run', 'r-4kx9m2\n'], // trailing newline
    ['task', 'r-4kx9m2.t0'], // n starts at 1
    ['task', 'r-4kx9m2.t03'], // no leading zero
    ['task', 'r-4kx9m2'], // missing suffix
    ['session', 's_k3m9q2x'], // 7 chars
    ['account', 'a_4kx9m2x'], // 7 chars
    ['profile', 'pf-7bq2zc'], // wrong separator
    ['plan', 'r-4kx9m2.v0'],
  ] as const)('rejects bad %s id %s', (kind, value) => {
    expect(isValidId(kind, value)).toBe(false);
  });

  it('rejects an id of another kind', () => {
    expect(isValidId('run', 'r-4kx9m2.t3')).toBe(false);
    expect(isValidId('task', 'r-4kx9m2.v1')).toBe(false);
  });

  it('rejects values that are not strings', () => {
    expect(isValidId('run', undefined)).toBe(false);
    expect(isValidId('run', null)).toBe(false);
    expect(isValidId('run', 42)).toBe(false);
  });
});
