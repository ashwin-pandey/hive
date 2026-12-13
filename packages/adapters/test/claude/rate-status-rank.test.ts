import { describe, expect, it } from 'vitest';
import { rateStatusRank } from '../../src/claude/rate-status-rank';

describe('rateStatusRank', () => {
  it('ranks allowed 0, allowed_warning 1, rejected 2', () => {
    expect(rateStatusRank('allowed')).toBe(0);
    expect(rateStatusRank('allowed_warning')).toBe(1);
    expect(rateStatusRank('rejected')).toBe(2);
  });
  it('orders the statuses worst last', () => {
    expect(rateStatusRank('rejected')).toBeGreaterThan(rateStatusRank('allowed_warning'));
    expect(rateStatusRank('allowed_warning')).toBeGreaterThan(rateStatusRank('allowed'));
  });
});
