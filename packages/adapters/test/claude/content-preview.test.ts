import { describe, expect, it } from 'vitest';
import { contentPreview } from '../../src/claude/content-preview';

describe('contentPreview', () => {
  it('returns a string unchanged when short', () => {
    expect(contentPreview('File created')).toBe('File created');
  });
  it('cuts a long string to 500 characters plus the ellipsis', () => {
    expect(contentPreview('x'.repeat(600))).toBe('x'.repeat(500) + '…');
  });
  it('joins the text blocks of an array with a newline and skips other blocks', () => {
    expect(contentPreview([{ type: 'text', text: 'one' }, { type: 'image', source: {} }, { type: 'text', text: 'two' }, null, { type: 'text', text: 5 }])).toBe('one\ntwo');
  });
  it('cuts the joined text of an array at 500 characters', () => {
    expect(contentPreview([{ type: 'text', text: 'y'.repeat(700) }])).toBe('y'.repeat(500) + '…');
  });
  it('returns the empty string for anything else', () => {
    expect(contentPreview(undefined)).toBe('');
    expect(contentPreview(null)).toBe('');
    expect(contentPreview({ type: 'text', text: 'a' })).toBe('');
    expect(contentPreview([])).toBe('');
  });
});
