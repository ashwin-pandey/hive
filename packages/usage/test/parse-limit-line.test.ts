import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseLimitLine } from '../src/parse-limit-line';

interface UntilCase { name: string; text: string; parsed: unknown }
const fixture = JSON.parse(readFileSync(new URL('../fixtures/limit-messages.json', import.meta.url), 'utf8')) as { until: UntilCase[] };

describe('parseLimitLine', () => {
  const singleLine = fixture.until.filter((c) => !c.text.includes('\n'));

  it('reads at least 34 single-line fixture cases', () => {
    expect(singleLine.length).toBe(34);
  });

  for (const c of singleLine) {
    it(`fixture: ${c.name}`, () => {
      expect(parseLimitLine(c.text)).toEqual(c.parsed);
    });
  }

  it('parses the limit line that sits inside the multi-line fixture', () => {
    expect(parseLimitLine('Session limit reached ∙ resets 7pm')).toEqual({
      kind: 'session', hour: 19, minute: 0, weekday: null, month: null, day: null, epoch_ms: null, zone: null,
    });
  });

  it('returns null for a line without the word limit', () => {
    expect(parseLimitLine('Error: request failed')).toBeNull();
  });

  it('returns null for a limit line without a reset time', () => {
    expect(parseLimitLine('Usage limit reached. Try again later.')).toBeNull();
  });

  it('strips leading quotes and markdown characters and trailing quotes', () => {
    expect(parseLimitLine('> **"5-hour limit reached ∙ resets 3pm"**')).toEqual({
      kind: 'session', hour: 15, minute: 0, weekday: null, month: null, day: null, epoch_ms: null, zone: null,
    });
  });

  it('accepts a 13-digit legacy epoch as milliseconds and a 10-digit one as seconds', () => {
    expect(parseLimitLine('Claude AI usage limit reached|1797163200000')?.epoch_ms).toBe(1797163200000);
    expect(parseLimitLine('Claude AI usage limit reached|1797163200')?.epoch_ms).toBe(1797163200000);
  });

  it('marks a legacy epoch line as weekly when it says weekly', () => {
    expect(parseLimitLine('Weekly limit reached|1797163200')?.kind).toBe('weekly');
  });

  it('never uses the zone text for the time, only reports it', () => {
    const p = parseLimitLine('You\'ve hit your limit - resets 11:30pm (Asia/Kolkata)');
    expect(p?.zone).toBe('Asia/Kolkata');
    expect(p?.hour).toBe(23);
    expect(p?.minute).toBe(30);
  });

  it('turns 12am into hour 0 and 12pm into hour 12', () => {
    expect(parseLimitLine('5-hour limit reached ∙ resets 12am')?.hour).toBe(0);
    expect(parseLimitLine('5-hour limit reached ∙ resets 12pm')?.hour).toBe(12);
  });
});
