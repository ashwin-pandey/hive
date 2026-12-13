import { describe, expect, it } from 'vitest';
import { truncateValue } from '../../src/prompts/truncate-value';

const alpha = 'abcdefghijklmnopqrstuvwxyz';
const row = (max: number, truncation: 'head' | 'tail' | 'error') => ({
  name: 'x', type: 'text', max, truncation, used_by: ['builder'], source: '',
});

describe('truncateValue', () => {
  it('returns a value that fits unchanged', () => {
    expect(truncateValue('x', alpha, row(26, 'error'))).toBe(alpha);
    expect(truncateValue('x', 'abc', row(20, 'head'))).toBe('abc');
  });

  it('head keeps the start and appends the marker', () => {
    const out = truncateValue('x', alpha, row(20, 'head'));
    expect(out).toBe('abcdefgh\n[truncated]');
    expect(out.length).toBe(20);
  });

  it('tail keeps the end and prepends the marker', () => {
    const out = truncateValue('x', alpha, row(20, 'tail'));
    expect(out).toBe('[truncated]\nstuvwxyz');
    expect(out.length).toBe(20);
  });

  it('error throws with the exact message', () => {
    expect(() => truncateValue('goal', alpha, row(10, 'error'))).toThrow(
      'variable goal exceeds max 10 (length 26, truncation error)',
    );
  });

  const EMOJI = String.fromCharCode(0xd83d, 0xde00);

  it('head drops a trailing high surrogate', () => {
    expect(truncateValue('x', 'ab' + EMOJI + 'cdefghijklmn', row(15, 'head'))).toBe('ab\n[truncated]');
  });

  it('tail drops a leading low surrogate', () => {
    // value length 17, max 15, keep 3: the kept tail starts with the low surrogate of the emoji
    const value = 'abcdefghijklm' + EMOJI + 'yz';
    expect(truncateValue('x', value, row(15, 'tail'))).toBe('[truncated]\nyz');
  });
});
