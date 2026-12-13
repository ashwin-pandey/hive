import { describe, it, expect } from 'vitest';
import { readCookie } from '../../src/auth/read-cookie';

describe('readCookie', () => {
  it('reads one cookie', () => {
    expect(readCookie('orch_token=abc', 'orch_token')).toBe('abc');
  });
  it('reads the named cookie among several, with spaces around the pairs', () => {
    expect(readCookie('theme=dark; orch_token=abc_-9 ; other=1', 'orch_token')).toBe('abc_-9');
  });
  it('returns null when the header is missing, the cookie is absent, or the name only matches as a suffix', () => {
    expect(readCookie(undefined, 'orch_token')).toBeNull();
    expect(readCookie('a=1; b=2', 'orch_token')).toBeNull();
    expect(readCookie('x_orch_token=abc', 'orch_token')).toBeNull();
    expect(readCookie('', 'orch_token')).toBeNull();
  });
  it('keeps "=" characters inside the value and returns an empty value as an empty string', () => {
    expect(readCookie('orch_token=a=b', 'orch_token')).toBe('a=b');
    expect(readCookie('orch_token=', 'orch_token')).toBe('');
  });
});
