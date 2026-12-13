import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseLimitMessage } from '../src/parse-limit-message';

interface UntilCase { name: string; text: string; parsed: unknown }
const fixture = JSON.parse(readFileSync(new URL('../fixtures/limit-messages.json', import.meta.url), 'utf8')) as { until: UntilCase[] };

describe('parseLimitMessage', () => {
  it('reads 35 fixture cases', () => {
    expect(fixture.until.length).toBe(35);
  });

  for (const c of fixture.until) {
    it(`fixture: ${c.name}`, () => {
      expect(parseLimitMessage(c.text)).toEqual(c.parsed);
    });
  }

  it('returns the first matching line when two lines match', () => {
    const text = 'Session limit reached ∙ resets 3pm\nWeekly limit reached ∙ resets Mon 9am';
    expect(parseLimitMessage(text)?.kind).toBe('session');
    expect(parseLimitMessage(text)?.hour).toBe(15);
  });

  it('splits on CRLF as well as LF', () => {
    expect(parseLimitMessage('noise\r\nSession limit reached ∙ resets 7pm\r\nmore')?.hour).toBe(19);
  });

  it('returns null for an empty string', () => {
    expect(parseLimitMessage('')).toBeNull();
  });

  it('returns null and does not throw for a non-string input', () => {
    expect(parseLimitMessage(undefined as unknown as string)).toBeNull();
    expect(parseLimitMessage(42 as unknown as string)).toBeNull();
  });
});
