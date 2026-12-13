import { describe, expect, it } from 'vitest';
import { PolicyError } from '../src/policy-error';
import type { PolicyErrorCode } from '../src/policy-error';

describe('PolicyError', () => {
  it('is an Error that carries code and detail and formats the message', () => {
    const e = new PolicyError('unsafe_glob', '../outside/**');
    expect(e).toBeInstanceOf(Error);
    expect(e).toBeInstanceOf(PolicyError);
    expect(e.code).toBe('unsafe_glob');
    expect(e.detail).toBe('../outside/**');
    expect(e.message).toBe('unsafe_glob: ../outside/**');
  });

  it('keeps an empty detail and every code value unchanged', () => {
    const codes: PolicyErrorCode[] = ['unknown_preset', 'invalid_role', 'invalid_id', 'unsafe_glob', 'unsupported_glob', 'reserved_glob'];
    for (const code of codes) {
      const e = new PolicyError(code, '');
      expect(e.code).toBe(code);
      expect(e.detail).toBe('');
      expect(e.message).toBe(`${code}: `);
    }
  });

  it('can be thrown and caught as a PolicyError', () => {
    let caught: unknown = null;
    try {
      throw new PolicyError('reserved_glob', '**');
    } catch (err) {
      caught = err;
    }
    expect(caught instanceof PolicyError).toBe(true);
    expect((caught as PolicyError).code).toBe('reserved_glob');
  });
});
