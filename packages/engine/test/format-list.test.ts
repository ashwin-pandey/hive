import { describe, it, expect } from 'vitest';
import { formatList, orNone } from '../src/prompt-vars/format-list';

describe('formatList', () => {
  it('prefixes each item with "- " and joins with newlines', () => {
    expect(formatList(['src/**', 'lib/**'])).toBe('- src/**\n- lib/**');
  });
  it('gives (none) for an empty list', () => {
    expect(formatList([])).toBe('(none)');
  });
});
describe('orNone', () => {
  it('returns the text, or (none) for null, undefined, empty and whitespace-only text', () => {
    expect(orNone('hello')).toBe('hello');
    expect(orNone(null)).toBe('(none)');
    expect(orNone(undefined)).toBe('(none)');
    expect(orNone('')).toBe('(none)');
    expect(orNone('   \n')).toBe('(none)');
  });
});
