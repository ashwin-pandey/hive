import { describe, expect, it } from 'vitest';
import { combineOutput } from '../src/combine-output';

describe('combineOutput', () => {
  it('returns stdout without trailing newlines', () => {
    expect(combineOutput('ok 3 tests\n', '', [])).toBe('ok 3 tests');
    expect(combineOutput('a\n\n\n', '', [])).toBe('a');
  });

  it('adds the stderr block and markers (spec example 17)', () => {
    expect(combineOutput('FAIL a\n', 'boom\n', ['[expected exit 0, got 1]'])).toBe('FAIL a\n--- stderr ---\nboom\n[expected exit 0, got 1]');
  });

  it('skips empty stdout and empty stderr', () => {
    expect(combineOutput('', 'boom\n', [])).toBe('--- stderr ---\nboom');
    expect(combineOutput('', '', ['[timed out after 60s]'])).toBe('[timed out after 60s]');
    expect(combineOutput('', '', [])).toBe('');
  });

  it('keeps several markers in order, one per line', () => {
    expect(combineOutput('x\n', '', ['[m1]', '[m2]'])).toBe('x\n[m1]\n[m2]');
  });

  it('treats stdout that is only newlines as empty', () => {
    expect(combineOutput('\n\n', 'e', [])).toBe('--- stderr ---\ne');
  });
});
