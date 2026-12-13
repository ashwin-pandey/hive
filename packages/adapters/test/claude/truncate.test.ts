import { describe, expect, it } from 'vitest';
import { truncate } from '../../src/claude/truncate';

describe('truncate', () => {
  it('returns a short text unchanged', () => {
    expect(truncate('abc', 5)).toBe('abc');
  });
  it('returns a text of exactly max characters unchanged', () => {
    expect(truncate('abcde', 5)).toBe('abcde');
  });
  it('cuts a longer text to max characters and appends the ellipsis character', () => {
    expect(truncate('abcdef', 5)).toBe('abcde…');
  });
  it('gives 501 characters for a 501-character text cut at 500', () => {
    const out = truncate('a'.repeat(501), 500);
    expect(out).toBe('a'.repeat(500) + '…');
    expect(out.length).toBe(501);
  });
  it('handles max 0 and the empty text', () => {
    expect(truncate('a', 0)).toBe('…');
    expect(truncate('', 0)).toBe('');
  });
});
