import { describe, expect, it } from 'vitest';
import { normalizeRateWindow } from '../../src/claude/normalize-rate-window';

describe('normalizeRateWindow', () => {
  it('converts epoch seconds to epoch milliseconds (recorded five_hour window)', () => {
    expect(normalizeRateWindow({ utilization: 0.39, resetsAt: 1797124200, status: 'allowed' })).toEqual({ utilization: 0.39, resets_at: 1797124200000, status: 'allowed' });
  });
  it('ignores extra keys such as surpassedThreshold', () => {
    expect(normalizeRateWindow({ utilization: 0.79, resetsAt: 1797454800, status: 'allowed_warning', surpassedThreshold: 0.75 })).toEqual({ utilization: 0.79, resets_at: 1797454800000, status: 'allowed_warning' });
  });
  it('rounds fractional seconds to whole milliseconds', () => {
    expect(normalizeRateWindow({ resetsAt: 1.0004 })?.resets_at).toBe(1000);
    expect(normalizeRateWindow({ resetsAt: 1.0006 })?.resets_at).toBe(1001);
  });
  it('gives null fields for missing or non-finite values and normalizes an unknown status', () => {
    expect(normalizeRateWindow({})).toEqual({ utilization: null, resets_at: null, status: null });
    expect(normalizeRateWindow({ utilization: 'x', resetsAt: Number.NaN, status: 'odd' })).toEqual({ utilization: null, resets_at: null, status: 'allowed_warning' });
  });
  it('returns null when the window is absent or not an object', () => {
    expect(normalizeRateWindow(undefined)).toBeNull();
    expect(normalizeRateWindow(null)).toBeNull();
    expect(normalizeRateWindow('x')).toBeNull();
    expect(normalizeRateWindow(3)).toBeNull();
  });
});
