import { describe, expect, it } from 'vitest';
import { normalizeRateStatus } from '../../src/claude/normalize-rate-status';

describe('normalizeRateStatus', () => {
  it('keeps the three known statuses', () => {
    expect(normalizeRateStatus('allowed')).toBe('allowed');
    expect(normalizeRateStatus('allowed_warning')).toBe('allowed_warning');
    expect(normalizeRateStatus('rejected')).toBe('rejected');
  });
  it('turns any other string into allowed_warning', () => {
    expect(normalizeRateStatus('queued')).toBe('allowed_warning');
    expect(normalizeRateStatus('')).toBe('allowed_warning');
  });
  it('does not treat inherited object property names as known statuses', () => {
    expect(normalizeRateStatus('constructor')).toBe('allowed_warning');
    expect(normalizeRateStatus('toString')).toBe('allowed_warning');
  });
  it('returns null for a value that is not a string', () => {
    expect(normalizeRateStatus(undefined)).toBeNull();
    expect(normalizeRateStatus(null)).toBeNull();
    expect(normalizeRateStatus(5)).toBeNull();
    expect(normalizeRateStatus({})).toBeNull();
  });
});
