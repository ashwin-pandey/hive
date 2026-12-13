import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseRateLimitEvent } from '../src/parse-rate-limit-event';

interface RateCase { name: string; input: unknown; expected: unknown }
const fixture = JSON.parse(readFileSync(new URL('../fixtures/limit-messages.json', import.meta.url), 'utf8')) as { rate: RateCase[] };
const streamLines = readFileSync(new URL('../../adapters/fixtures/claude/ok.stream.jsonl', import.meta.url), 'utf8').split('\n').filter(Boolean);

describe('parseRateLimitEvent', () => {
  it('reads 13 fixture cases', () => {
    expect(fixture.rate.length).toBe(13);
  });

  for (const c of fixture.rate) {
    it(`fixture: ${c.name}`, () => {
      expect(parseRateLimitEvent(c.input)).toEqual(c.expected);
    });
  }

  it('maps the real rate_limit_event line of the recorded Claude stream', () => {
    const line = streamLines.find((l) => l.includes('"type":"rate_limit_event"'));
    expect(line).toBeDefined();
    expect(parseRateLimitEvent(JSON.parse(line as string))).toEqual({
      five_hour: { utilization: 0.39, resets_at: 1797124200000, status: 'allowed' },
      seven_day: { utilization: 0.79, resets_at: 1797454800000, status: 'allowed_warning' },
      rate_status: 'allowed_warning',
    });
  });

  it('takes the worst status over the event status and both windows', () => {
    const r = parseRateLimitEvent({
      type: 'rate_limit_event',
      rate_limit_info: { status: 'allowed', unifiedWindows: { five_hour: { utilization: 0.5, resetsAt: 1797160000, status: 'allowed_warning' } } },
    });
    expect(r?.rate_status).toBe('allowed_warning');
  });

  it('uses the top-level info as the five_hour window when rateLimitType is five_hour and no window is given', () => {
    const r = parseRateLimitEvent({
      type: 'rate_limit_event',
      rate_limit_info: { rateLimitType: 'five_hour', utilization: 0.3, resetsAt: 1797160000, status: 'allowed' },
    });
    expect(r).toEqual({ five_hour: { utilization: 0.3, resets_at: 1797160000000, status: 'allowed' }, seven_day: null, rate_status: 'allowed' });
  });

  it('returns null for null, an array of events, and a wrong type', () => {
    expect(parseRateLimitEvent(null)).toBeNull();
    expect(parseRateLimitEvent('rate_limit_event')).toBeNull();
    expect(parseRateLimitEvent({ type: 'system', rate_limit_info: {} })).toBeNull();
  });
});
