import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { ParsedLimit, RateLimitInfo } from '@orch/core/ports';
import { resolveLimitUntil } from '../src/resolve-limit-until';

interface ResolveCase { name: string; input: { rate: RateLimitInfo | null; parsed: ParsedLimit | null; tz: number }; expected: unknown }
const fixture = JSON.parse(readFileSync(new URL('../fixtures/limit-messages.json', import.meta.url), 'utf8')) as { now_ms: number; resolve: ResolveCase[] };

describe('resolveLimitUntil', () => {
  it('reads 5 fixture cases', () => {
    expect(fixture.resolve.length).toBe(5);
  });

  for (const c of fixture.resolve) {
    it(`fixture: ${c.name}`, () => {
      expect(resolveLimitUntil({ rate: c.input.rate, parsed: c.input.parsed, now: fixture.now_ms, tz: c.input.tz })).toEqual(c.expected);
    });
  }

  it('falls back to now + 30 minutes with no rate event and no message', () => {
    expect(resolveLimitUntil({ rate: null, parsed: null, now: 1000 })).toEqual({ limit_until: 1000 + 1_800_000, source: 'fallback' });
  });

  it('ignores a rejected window whose reset equals now (must be strictly later)', () => {
    const rate: RateLimitInfo = {
      five_hour: { utilization: 1, resets_at: 1000, status: 'rejected' }, seven_day: null, rate_status: 'rejected',
    };
    expect(resolveLimitUntil({ rate, parsed: null, now: 1000 }).source).toBe('fallback');
  });
});
