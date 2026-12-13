import { describe, it, expect } from 'vitest';
import { generateToken, tokenMatches } from '../../src/auth/token';

describe('generateToken', () => {
  it('returns 43 base64url characters', () => {
    const t = generateToken();
    expect(t).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });
  it('returns a different token each call', () => {
    expect(generateToken()).not.toBe(generateToken());
  });
});

describe('tokenMatches', () => {
  const token = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQ';
  it('accepts the exact token', () => {
    expect(tokenMatches(token, token)).toBe(true);
  });
  it('rejects a wrong token, a prefix, an empty string and different lengths without throwing', () => {
    expect(tokenMatches(token.slice(0, -1) + 'X', token)).toBe(false);
    expect(tokenMatches(token.slice(0, 20), token)).toBe(false);
    expect(tokenMatches('', token)).toBe(false);
    expect(tokenMatches(token + 'x', token)).toBe(false);
  });
  it('rejects values that are not strings', () => {
    expect(tokenMatches(undefined, token)).toBe(false);
    expect(tokenMatches(null, token)).toBe(false);
    expect(tokenMatches(42, token)).toBe(false);
    expect(tokenMatches(['a'], token)).toBe(false);
  });
});
