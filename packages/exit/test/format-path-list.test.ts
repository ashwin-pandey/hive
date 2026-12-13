import { describe, expect, it } from 'vitest';
import { formatPathList } from '../src/format-path-list';

describe('formatPathList', () => {
  it('puts the header first and one line per entry', () => {
    expect(formatPathList('out of scope: 2 file(s)', ['a.ts', 'b.ts'])).toBe('out of scope: 2 file(s)\na.ts\nb.ts');
  });

  it('returns only the header when there are no lines', () => {
    expect(formatPathList('h', [])).toBe('h');
  });

  it('keeps all 50 lines when exactly 50 are given', () => {
    const lines = Array.from({ length: 50 }, (_, i) => `f${i}`);
    const out = formatPathList('h', lines).split('\n');
    expect(out).toHaveLength(51);
    expect(out[50]).toBe('f49');
  });

  it('cuts at 50 lines and reports how many were left out', () => {
    const lines = Array.from({ length: 53 }, (_, i) => `f${i}`);
    const out = formatPathList('h', lines).split('\n');
    expect(out).toHaveLength(52);
    expect(out[0]).toBe('h');
    expect(out[50]).toBe('f49');
    expect(out[51]).toBe('... and 3 more');
  });

  it('honours an explicit limit', () => {
    expect(formatPathList('h', ['a', 'b', 'c'], 2)).toBe('h\na\nb\n... and 1 more');
  });
});
