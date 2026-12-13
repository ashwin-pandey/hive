import { describe, expect, it } from 'vitest';
import { accountParkedUntil } from '../../src/scheduler/account-parked-until';
import type { Account, ProfileId } from '../../src/types';

const NOW = 1_800_000_000_000;
const H = 3_600_000;
const W = 18_000_000;
type Row = { profile_id: ProfileId; started_at: number; exit_reason: null | 'spawn_failed' };
const acc = (o: Partial<Account> = {}): Account => ({
  id: 'a_aaaaaa', provider: 'claude_code', label: 'A1', config_dir: '/x', state: 'connected', max_sessions_per_5h: null,
  limit_until: null, five_hour_utilization: null, five_hour_resets_at: null, seven_day_utilization: null, seven_day_resets_at: null,
  rate_status: null, rate_updated_at: null, created_at: 0, ...o,
});
const call = (account: Account, sessions: Row[] = []) =>
  accountParkedUntil({ account, profile_ids: ['pf_aaaaaa', 'pf_cccccc'], sessions, park_threshold: 0.9, window_ms: W, now: NOW });

describe('accountParkedUntil', () => {
  it('is not parked for a clean account', () => {
    expect(call(acc())).toEqual({ parked: false });
  });
  it('parks until limit_until when it is in the future', () => {
    expect(call(acc({ limit_until: NOW + 30 * 60_000 }))).toEqual({ parked: true, until: NOW + 1_800_000 });
  });
  it('ignores a limit_until equal to now', () => {
    expect(call(acc({ limit_until: NOW }))).toEqual({ parked: false });
  });
  it('parks at exactly the threshold until the five-hour reset', () => {
    expect(call(acc({ five_hour_utilization: 0.9, five_hour_resets_at: NOW + 2 * H }))).toEqual({ parked: true, until: NOW + 2 * H });
  });
  it('ignores a stale utilization snapshot whose window already reset', () => {
    expect(call(acc({ five_hour_utilization: 0.95, five_hour_resets_at: NOW - 1 }))).toEqual({ parked: false });
  });
  it('parks with unknown until when utilization is high and the reset time is null', () => {
    expect(call(acc({ five_hour_utilization: 0.95 }))).toEqual({ parked: true, until: null });
  });
  it('does not park below the threshold', () => {
    expect(call(acc({ five_hour_utilization: 0.89, five_hour_resets_at: NOW + H }))).toEqual({ parked: false });
  });
  it('parks a rejected account until the earlier reset', () => {
    expect(call(acc({ rate_status: 'rejected', five_hour_resets_at: NOW + H, seven_day_resets_at: NOW + 48 * H }))).toEqual({ parked: true, until: NOW + H });
  });
  it('ignores a rejected status whose earliest reset has passed', () => {
    expect(call(acc({ rate_status: 'rejected', five_hour_resets_at: NOW - 5, seven_day_resets_at: NOW + 48 * H }))).toEqual({ parked: false });
  });
  it('parks a rejected account with both resets null and unknown until', () => {
    expect(call(acc({ rate_status: 'rejected' }))).toEqual({ parked: true, until: null });
  });
  it('never parks for allowed_warning', () => {
    expect(call(acc({ rate_status: 'allowed_warning', five_hour_utilization: 0.89 }))).toEqual({ parked: false });
  });
  it('parks when the manual cap is reached, until the oldest in-window start plus the window', () => {
    const sessions: Row[] = [
      { profile_id: 'pf_aaaaaa', started_at: NOW - 4 * H, exit_reason: null },
      { profile_id: 'pf_cccccc', started_at: NOW - 2 * H, exit_reason: null },
      { profile_id: 'pf_aaaaaa', started_at: NOW - 6 * H, exit_reason: null },
    ];
    expect(call(acc({ max_sessions_per_5h: 2 }), sessions)).toEqual({ parked: true, until: NOW + H });
  });
  it('does not count spawn_failed sessions toward the cap', () => {
    const sessions: Row[] = [
      { profile_id: 'pf_aaaaaa', started_at: NOW - 4 * H, exit_reason: null },
      { profile_id: 'pf_aaaaaa', started_at: NOW - 2 * H, exit_reason: 'spawn_failed' },
    ];
    expect(call(acc({ max_sessions_per_5h: 2 }), sessions)).toEqual({ parked: false });
  });
  it('uses the (count - cap)-th oldest start when over the cap', () => {
    const sessions: Row[] = [3 * H, 2 * H, 1 * H].map((d) => ({ profile_id: 'pf_aaaaaa', started_at: NOW - d, exit_reason: null }));
    expect(call(acc({ max_sessions_per_5h: 2 }), sessions)).toEqual({ parked: true, until: NOW - 2 * H + W });
  });
  it('takes the latest until when several conditions hold', () => {
    expect(call(acc({ limit_until: NOW + H, five_hour_utilization: 0.95, five_hour_resets_at: NOW + 2 * H }))).toEqual({ parked: true, until: NOW + 2 * H });
  });
  it('gives unknown until when any holding condition has a null until', () => {
    expect(call(acc({ limit_until: NOW + H, five_hour_utilization: 0.95 }))).toEqual({ parked: true, until: null });
  });
});
