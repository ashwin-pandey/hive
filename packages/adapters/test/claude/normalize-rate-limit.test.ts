import { describe, expect, it } from 'vitest';
import { normalizeRateLimit } from '../../src/claude/normalize-rate-limit';

describe('normalizeRateLimit', () => {
  it('maps the recorded rate_limit_info (ok fixture) and never uses overageStatus', () => {
    const info = {
      status: 'allowed_warning', resetsAt: 1797454800, rateLimitType: 'seven_day', utilization: 0.79, surpassedThreshold: 0.75, overageStatus: 'rejected', isUsingOverage: false,
      unifiedWindows: { five_hour: { utilization: 0.39, resetsAt: 1797124200, status: 'allowed' }, seven_day: { utilization: 0.79, resetsAt: 1797454800, status: 'allowed_warning', surpassedThreshold: 0.75 } },
    };
    expect(normalizeRateLimit(info)).toEqual({
      type: 'rate_limit', status: 'allowed_warning', rate_limit_type: 'seven_day', resets_at: 1797454800000,
      five_hour: { utilization: 0.39, resets_at: 1797124200000, status: 'allowed' }, seven_day: { utilization: 0.79, resets_at: 1797454800000, status: 'allowed_warning' },
    });
  });
  it('takes the worst of the overall status and the window statuses', () => {
    const e = normalizeRateLimit({ status: 'allowed', unifiedWindows: { five_hour: { utilization: 1, resetsAt: 1800003600, status: 'rejected' }, seven_day: { utilization: 0.1, resetsAt: 1800400000, status: 'allowed' } } });
    expect(e.status).toBe('rejected');
    expect(e.five_hour).toEqual({ utilization: 1, resets_at: 1800003600000, status: 'rejected' });
    expect(e.resets_at).toBeNull();
    expect(e.rate_limit_type).toBeNull();
  });
  it('uses allowed when the overall status is missing and no window is present', () => {
    expect(normalizeRateLimit({})).toEqual({ type: 'rate_limit', status: 'allowed', rate_limit_type: null, resets_at: null, five_hour: null, seven_day: null });
  });
  it('turns an unknown overall status into allowed_warning', () => {
    expect(normalizeRateLimit({ status: 'bogus' }).status).toBe('allowed_warning');
  });
});
