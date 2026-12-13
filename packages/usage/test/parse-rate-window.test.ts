import { describe, expect, it } from 'vitest';
import { parseRateWindow } from '../src/parse-rate-window';

describe('parseRateWindow', () => {
  it('converts resetsAt seconds to milliseconds and keeps a valid status', () => {
    expect(parseRateWindow({ utilization: 0.39, resetsAt: 1797124200, status: 'allowed' })).toEqual({
      utilization: 0.39, resets_at: 1797124200000, status: 'allowed',
    });
  });

  it('keeps resetsAt that is already in milliseconds (>= 1e11)', () => {
    expect(parseRateWindow({ utilization: 0.2, resetsAt: 1797160000000, status: 'allowed' })?.resets_at).toBe(1797160000000);
  });

  it('clamps utilization to 0..1', () => {
    expect(parseRateWindow({ utilization: 1.7, resetsAt: 1797160000 })?.utilization).toBe(1);
    expect(parseRateWindow({ utilization: -0.4, resetsAt: 1797160000 })?.utilization).toBe(0);
  });

  it('gives resets_at null for a missing, zero, negative or non-finite resetsAt', () => {
    expect(parseRateWindow({ utilization: 0.2 })?.resets_at).toBeNull();
    expect(parseRateWindow({ utilization: 0.2, resetsAt: 0 })?.resets_at).toBeNull();
    expect(parseRateWindow({ utilization: 0.2, resetsAt: -5 })?.resets_at).toBeNull();
    expect(parseRateWindow({ utilization: 0.2, resetsAt: Infinity })?.resets_at).toBeNull();
  });

  it('gives status null for an unknown status string', () => {
    expect(parseRateWindow({ utilization: 0.2, resetsAt: 1797160000, status: 'blocked' })?.status).toBeNull();
  });

  it('rounds fractional seconds to a whole millisecond', () => {
    expect(parseRateWindow({ utilization: 0.2, resetsAt: 1797160000.0004 })?.resets_at).toBe(1797160000000);
  });

  it('returns null when it is not an object, is an array, or utilization is not a finite number', () => {
    expect(parseRateWindow(null)).toBeNull();
    expect(parseRateWindow('x')).toBeNull();
    expect(parseRateWindow([])).toBeNull();
    expect(parseRateWindow({ utilization: 'high' })).toBeNull();
    expect(parseRateWindow({ utilization: NaN })).toBeNull();
    expect(parseRateWindow({})).toBeNull();
  });
});
