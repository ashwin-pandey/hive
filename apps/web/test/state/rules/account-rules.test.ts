import { describe, expect, it } from 'vitest';
import { makeEvent } from '../../helpers/make-event';
import { stateFromFixture } from '../../helpers/state-from-fixture';
import { initialState } from '../../../src/state/initial-state';
import { limitHit } from '../../../src/state/rules/limit-hit';
import { usageUpdated } from '../../../src/state/rules/usage-updated';

const A = 'a_4kx9m2';
const TS = '2026-12-13T09:21:00.000Z';

describe('limitHit', () => {
  const ev = (account: string) => makeEvent({ run_id: null, kind: 'limit.hit', payload: { account_id: account, resets_at: 1797120000000 } });
  it('golden: sets limit_until, rejected status and rate_updated_at', () => {
    const s = limitHit(stateFromFixture('running'), ev(A));
    expect(s.accounts[A]?.limit_until).toBe('2026-12-13T00:00:00.000Z');
    expect(s.accounts[A]?.rate_status).toBe('rejected');
    expect(s.accounts[A]?.rate_updated_at).toBe(TS);
  });
  it('queues an accounts refetch for an unknown account', () => {
    const s = limitHit(initialState(), ev('a_zzzzzz'));
    expect(s.pending).toEqual([{ kind: 'accounts' }]);
    expect(s.accounts).toEqual({});
  });
});

describe('usageUpdated', () => {
  const ev = (over: Record<string, unknown>, ts = TS, account = A) =>
    makeEvent({ run_id: null, ts, kind: 'usage.updated', payload: { account_id: account, five_hour_utilization: 0.5, seven_day_utilization: 0.2, rate_status: 'allowed_warning', ...over } });
  it('sets both utilizations, the rate status and rate_updated_at', () => {
    const a = usageUpdated(stateFromFixture('running'), ev({})).accounts[A]!;
    expect([a.five_hour_utilization, a.seven_day_utilization, a.rate_status, a.rate_updated_at]).toEqual([0.5, 0.2, 'allowed_warning', TS]);
  });
  it('keeps a future limit_until', () => {
    const s = usageUpdated(stateFromFixture('limit-banner'), ev({ rate_status: 'allowed' }));
    expect(s.accounts[A]?.limit_until).toBe('2026-12-13T13:00:00.000Z');
  });
  it('clears limit_until once it has passed and the status is not rejected', () => {
    const s = usageUpdated(stateFromFixture('limit-banner'), ev({ rate_status: 'allowed' }, '2026-12-13T13:00:00.000Z'));
    expect(s.accounts[A]?.limit_until).toBeNull();
  });
  it('keeps limit_until when the status is still rejected', () => {
    const s = usageUpdated(stateFromFixture('limit-banner'), ev({ rate_status: 'rejected' }, '2026-12-13T14:00:00.000Z'));
    expect(s.accounts[A]?.limit_until).toBe('2026-12-13T13:00:00.000Z');
  });
  it('accepts nulls', () => {
    const a = usageUpdated(stateFromFixture('running'), ev({ five_hour_utilization: null, seven_day_utilization: null, rate_status: null })).accounts[A]!;
    expect([a.five_hour_utilization, a.seven_day_utilization, a.rate_status]).toEqual([null, null, null]);
  });
  it('queues an accounts refetch for an unknown account', () => {
    expect(usageUpdated(initialState(), ev({}, TS, 'a_zzzzzz')).pending).toEqual([{ kind: 'accounts' }]);
  });
});
