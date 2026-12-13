import { describe, expect, it } from 'vitest';
import { normalizeValue } from '../../src/prompts/normalize-value';

describe('normalizeValue', () => {
  it('converts CRLF and CR to LF', () => {
    expect(normalizeValue('a\r\nb\rc')).toBe('a\nb\nc');
  });

  it('removes NUL characters', () => {
    expect(normalizeValue('a\u0000b\u0000')).toBe('ab');
  });

  it('removes trailing newlines but keeps leading whitespace and inner text', () => {
    expect(normalizeValue('  x\n\ny\n\n\n')).toBe('  x\n\ny');
    expect(normalizeValue('\n\nz')).toBe('\n\nz');
  });

  it('returns an empty string when only newlines remain', () => {
    expect(normalizeValue('\r\n\r\n')).toBe('');
    expect(normalizeValue('')).toBe('');
  });
});
