import { describe, expect, it } from 'vitest';
import { computeLimitUntil } from '../src/compute-limit-until';
import { createUsageOps } from '../src/create-usage-ops';
import { parseLimitMessage } from '../src/parse-limit-message';
import { parseRateLimitEvent } from '../src/parse-rate-limit-event';
import { resolveLimitUntil } from '../src/resolve-limit-until';
import { sessionsInWindow } from '../src/sessions-in-window';

describe('createUsageOps', () => {
  const ops = createUsageOps();

  it('exposes exactly the five UsageOps methods and nothing else', () => {
    expect(Object.keys(ops).sort()).toEqual(['computeLimitUntil', 'parseLimitMessage', 'parseRateLimitEvent', 'resolveLimitUntil', 'sessionsInWindow']);
  });

  it('wires each method to its own function', () => {
    expect(ops.parseLimitMessage).toBe(parseLimitMessage);
    expect(ops.computeLimitUntil).toBe(computeLimitUntil);
    expect(ops.parseRateLimitEvent).toBe(parseRateLimitEvent);
    expect(ops.sessionsInWindow).toBe(sessionsInWindow);
    expect(ops.resolveLimitUntil).toBe(resolveLimitUntil);
  });

  it('works end to end: a message parses, then computes the next reset time', () => {
    const parsed = ops.parseLimitMessage('5-hour limit reached ∙ resets 3pm');
    expect(parsed).not.toBeNull();
    expect(ops.computeLimitUntil(parsed as NonNullable<typeof parsed>, Date.UTC(2026, 11, 13, 10, 0, 0), 330)).toBe(Date.UTC(2026, 11, 14, 9, 30, 0));
  });

  it('returns a new object for each call', () => {
    expect(createUsageOps()).not.toBe(createUsageOps());
  });
});
