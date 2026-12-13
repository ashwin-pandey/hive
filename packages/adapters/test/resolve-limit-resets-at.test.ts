import { describe, expect, it } from 'vitest';
import { resolveLimitResetsAt } from '../src/resolve-limit-resets-at';

const NOW = 1800000000000;
const rate = (resets_at: number | null) => ({ type: 'rate_limit' as const, status: 'rejected' as const, rate_limit_type: null, resets_at: null, five_hour: { utilization: 1, resets_at, status: 'rejected' as const }, seven_day: null });

describe('resolveLimitResetsAt', () => {
  it('prefers the limit message time', () => {
    expect(resolveLimitResetsAt({ summary: { rejected_resets_at: 2, latest_rate: rate(3) }, limitMessage: { resets_at: 1 }, now: NOW })).toBe(1);
  });
  it('then the rejected window reset', () => {
    expect(resolveLimitResetsAt({ summary: { rejected_resets_at: 2, latest_rate: rate(3) }, limitMessage: { resets_at: null }, now: NOW })).toBe(2);
    expect(resolveLimitResetsAt({ summary: { rejected_resets_at: 2, latest_rate: rate(3) }, limitMessage: null, now: NOW })).toBe(2);
  });
  it('then the five_hour reset of the latest rate event', () => {
    expect(resolveLimitResetsAt({ summary: { rejected_resets_at: null, latest_rate: rate(3) }, limitMessage: null, now: NOW })).toBe(3);
  });
  it('finally now plus five hours (18000000 ms)', () => {
    expect(resolveLimitResetsAt({ summary: { rejected_resets_at: null, latest_rate: null }, limitMessage: null, now: NOW })).toBe(1800018000000);
    expect(resolveLimitResetsAt({ summary: { rejected_resets_at: null, latest_rate: rate(null) }, limitMessage: { resets_at: null }, now: NOW })).toBe(1800018000000);
  });
});
