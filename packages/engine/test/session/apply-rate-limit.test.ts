import { describe, it, expect } from 'vitest';
import type { RateLimitEvent } from '@orch/core';
import { createTestEnv } from '../../src/testing/test-env';
import { seedWorld } from '../../src/testing/seed';
import { applyRateLimit } from '../../src/apply-rate-limit';

const ev = (over: Partial<RateLimitEvent> = {}): RateLimitEvent => ({ type: 'rate_limit', status: 'allowed', rate_limit_type: 'five_hour', resets_at: null, five_hour: { utilization: 0.5, resets_at: 1800003600000, status: 'allowed' }, seven_day: { utilization: 0.2, resets_at: 1800500000000, status: 'allowed' }, ...over });

describe('applyRateLimit', () => {
  it('stores both windows, status and time, and writes usage.updated and a log line', () => {
    const env = createTestEnv();
    seedWorld(env.db);
    applyRateLimit(env.ctx, 'a_000001', ev());
    expect(env.db.tables.accounts.get('a_000001')).toMatchObject({ five_hour_utilization: 0.5, five_hour_resets_at: 1800003600000, seven_day_utilization: 0.2, seven_day_resets_at: 1800500000000, rate_status: 'allowed', rate_updated_at: 1800000000000 });
    expect(env.db.tables.events).toEqual([expect.objectContaining({ kind: 'usage.updated', run_id: null, task_id: null, session_id: null, payload: { account_id: 'a_000001', five_hour_utilization: 0.5, seven_day_utilization: 0.2, rate_status: 'allowed' } })]);
    expect(env.log.find('usage.updated')[0]!.fields).toEqual({ account: 'a_000001', five_hour: 0.5, seven_day: 0.2, status: 'allowed' });
  });
  it('keeps the old value of a window that is null in the event', () => {
    const env = createTestEnv();
    seedWorld(env.db);
    applyRateLimit(env.ctx, 'a_000001', ev());
    applyRateLimit(env.ctx, 'a_000001', ev({ five_hour: null, seven_day: { utilization: 0.3, resets_at: 1800500000000, status: 'allowed_warning' }, status: 'allowed_warning' }));
    expect(env.db.tables.accounts.get('a_000001')).toMatchObject({ five_hour_utilization: 0.5, five_hour_resets_at: 1800003600000, seven_day_utilization: 0.3, rate_status: 'allowed_warning' });
    expect(env.db.tables.events.length).toBe(2);
  });
  it('an identical event updates rate_updated_at but writes no new event', () => {
    const env = createTestEnv();
    seedWorld(env.db);
    applyRateLimit(env.ctx, 'a_000001', ev());
    env.clock.advance(5000);
    applyRateLimit(env.ctx, 'a_000001', ev());
    expect(env.db.tables.accounts.get('a_000001')!.rate_updated_at).toBe(1800000005000);
    expect(env.db.tables.events.length).toBe(1);
  });
  it('a rejected status is stored but never changes any task', () => {
    const env = createTestEnv();
    seedWorld(env.db);
    applyRateLimit(env.ctx, 'a_000001', ev({ status: 'rejected' }));
    expect(env.db.tables.accounts.get('a_000001')!.rate_status).toBe('rejected');
    expect(env.db.tables.tasks.size).toBe(0);
  });
  it('an unknown account does nothing', () => {
    const env = createTestEnv();
    applyRateLimit(env.ctx, 'a_999999', ev());
    expect(env.db.tables.events.length).toBe(0);
  });
});
