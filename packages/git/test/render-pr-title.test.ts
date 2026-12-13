import { describe, expect, it } from 'vitest';
import { renderPrTitle } from '../src/render-pr-title';

describe('renderPrTitle', () => {
  it('prefixes the ticket and uses only the first line', () => {
    expect(renderPrTitle({ ticket: 'ITT-123', goal: 'Add health endpoint\nmore' })).toBe('ITT-123: Add health endpoint');
  });
  it('without a ticket the title is the first line', () => {
    expect(renderPrTitle({ ticket: null, goal: 'Add health endpoint' })).toBe('Add health endpoint');
  });
  it('an 80-char first line becomes its first 69 chars plus "..."', () => {
    const goal = 'x'.repeat(80);
    expect(renderPrTitle({ ticket: null, goal })).toBe('x'.repeat(69) + '...');
  });
  it('a 72-char first line is kept, a 73-char one is cut', () => {
    expect(renderPrTitle({ ticket: null, goal: 'y'.repeat(72) })).toBe('y'.repeat(72));
    expect(renderPrTitle({ ticket: null, goal: 'y'.repeat(73) })).toBe('y'.repeat(69) + '...');
  });
  it('trims the line and handles CRLF', () => {
    expect(renderPrTitle({ ticket: 'T-1', goal: '   Fix it   \r\nsecond' })).toBe('T-1: Fix it');
  });
  it('the 72-char limit applies to the line, not to the ticket prefix', () => {
    expect(renderPrTitle({ ticket: 'ITT-9', goal: 'z'.repeat(72) })).toBe('ITT-9: ' + 'z'.repeat(72));
  });
});
