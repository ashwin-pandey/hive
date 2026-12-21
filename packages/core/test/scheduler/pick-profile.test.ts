import { describe, expect, it } from 'vitest';
import { pickProfile } from '../../src/scheduler/pick-profile';
import type { Account, AccountId, PickInput, Profile, ProfileId } from '../../src/types';

const NOW = 1_800_000_000_000;
const H = 3_600_000;
type Sess = PickInput['sessions'][number];
const A1 = 'a_aaaaaa';
const A2 = 'a_bbbbbb';
const account = (id: AccountId, o: Partial<Account> = {}): Account => ({
  id, provider: 'claude_code', label: id, config_dir: '/x', state: 'connected', max_sessions_per_5h: null, limit_until: null,
  five_hour_utilization: null, five_hour_resets_at: null, seven_day_utilization: null, seven_day_resets_at: null,
  rate_status: null, rate_updated_at: null, created_at: 0, ...o,
});
const PF: Record<string, Profile> = {
  pf_aaaaaa: { id: 'pf_aaaaaa', account_id: A1, label: 'a', model: 'haiku', roles: ['builder', 'qa'], max_parallel: 1, state: 'active', created_at: 0 },
  pf_bbbbbb: { id: 'pf_bbbbbb', account_id: A2, label: 'b', model: 'haiku', roles: ['builder', 'qa'], max_parallel: 1, state: 'active', created_at: 0 },
  pf_cccccc: { id: 'pf_cccccc', account_id: A1, label: 'c', model: 'sonnet', roles: ['builder'], max_parallel: 1, state: 'active', created_at: 0 },
};
const running = (profile_id: ProfileId): Sess => ({ profile_id, state: 'running', started_at: NOW - 1000, exit_reason: null });
const pick = (ids: string[], o: Partial<PickInput> = {}, a1: Partial<Account> = {}, a2: Partial<Account> = {}) =>
  pickProfile({
    role: 'builder', builder_profile_id: null, profiles: ids.map((i) => PF[i] as Profile),
    accounts: [account(A1, a1), account(A2, a2)], sessions: [], disallowed_models: [], park_threshold: 0.9,
    window_ms: 18_000_000, now: NOW, ...o,
  });
const ok = (profile_id: string) => ({ ok: true, profile_id });
const wait = (reason: string, until: number | null) => ({ ok: false, reason, until });

describe('pickProfile: retries prefer a capable model', () => {
  it('a first attempt takes the least busy profile, small or not', () => {
    expect(pick(['pf_aaaaaa', 'pf_cccccc'])).toEqual(ok('pf_aaaaaa'));
  });
  it('a retry goes to the capable profile even when a small one is idle', () => {
    expect(pick(['pf_aaaaaa', 'pf_cccccc'], { prefer_capable: true })).toEqual(ok('pf_cccccc'));
  });
  it('a retry waits for a busy capable profile instead of using a small one', () => {
    expect(pick(['pf_aaaaaa', 'pf_cccccc'], { prefer_capable: true, sessions: [running('pf_cccccc')] })).toEqual(wait('waiting_slot', null));
  });
  it('a retry still uses a small profile when no capable one is eligible', () => {
    expect(pick(['pf_aaaaaa', 'pf_bbbbbb'], { prefer_capable: true })).toEqual(ok('pf_aaaaaa'));
  });
  it('a retry skips a capable profile whose account is parked and uses a small one on another account', () => {
    expect(pick(['pf_bbbbbb', 'pf_cccccc'], { prefer_capable: true }, { five_hour_utilization: 0.95, five_hour_resets_at: NOW + H })).toEqual(ok('pf_bbbbbb'));
  });
  it('QA prefers a capable reviewer, but never the builder profile itself', () => {
    const qaPf = { ...PF.pf_cccccc!, roles: ['builder', 'qa'] as Profile['roles'] };
    const base = { role: 'qa' as const, accounts: [account(A1), account(A2)], sessions: [], disallowed_models: [], park_threshold: 0.9, window_ms: 18_000_000, now: NOW, prefer_capable: true };
    expect(pickProfile({ ...base, builder_profile_id: 'pf_aaaaaa' as ProfileId, profiles: [PF.pf_aaaaaa!, PF.pf_bbbbbb!, qaPf] })).toEqual(ok('pf_cccccc'));
    expect(pickProfile({ ...base, builder_profile_id: 'pf_cccccc' as ProfileId, profiles: [PF.pf_aaaaaa!, PF.pf_bbbbbb!, qaPf] })).toEqual(ok('pf_aaaaaa'));
  });
});

describe('pickProfile', () => {
  it('1: ties on running count go to the smaller profile id', () => {
    expect(pick(['pf_bbbbbb', 'pf_aaaaaa'])).toEqual(ok('pf_aaaaaa'));
  });
  it('2: prefers the profile with fewer running sessions', () => {
    expect(pick(['pf_aaaaaa', 'pf_bbbbbb'], { sessions: [running('pf_aaaaaa')] })).toEqual(ok('pf_bbbbbb'));
  });
  it('3a: qa never reuses the builder profile', () => {
    expect(pick(['pf_aaaaaa'], { role: 'qa', builder_profile_id: 'pf_aaaaaa' })).toEqual(wait('waiting_qa', null));
  });
  it('3b: qa picks another profile', () => {
    expect(pick(['pf_aaaaaa', 'pf_bbbbbb'], { role: 'qa', builder_profile_id: 'pf_aaaaaa' })).toEqual(ok('pf_bbbbbb'));
  });
  it('4a: a disallowed model is not eligible', () => {
    expect(pick(['pf_cccccc'], { disallowed_models: ['sonnet'] })).toEqual(wait('waiting_profile', null));
  });
  it('4b: a profile without the role is not eligible', () => {
    expect(pick(['pf_aaaaaa'], { role: 'planner' })).toEqual(wait('waiting_profile', null));
  });
  it('5a: skips an account at or above the park threshold', () => {
    expect(pick(['pf_aaaaaa', 'pf_bbbbbb'], {}, { five_hour_utilization: 0.92, five_hour_resets_at: NOW + 2 * H }, { five_hour_utilization: 0.5 })).toEqual(ok('pf_bbbbbb'));
  });
  it('5b: exactly the threshold parks and reports the reset time', () => {
    expect(pick(['pf_aaaaaa'], {}, { five_hour_utilization: 0.9, five_hour_resets_at: NOW + 2 * H })).toEqual(wait('waiting_quota', 1_800_007_200_000));
  });
  it('5c: a stale utilization snapshot is ignored', () => {
    expect(pick(['pf_aaaaaa'], {}, { five_hour_utilization: 0.95, five_hour_resets_at: NOW - 1 })).toEqual(ok('pf_aaaaaa'));
  });
  it('6a: a rejected account waits for the earlier reset', () => {
    expect(pick(['pf_aaaaaa'], {}, { rate_status: 'rejected', five_hour_resets_at: NOW + H, seven_day_resets_at: NOW + 48 * H })).toEqual(wait('waiting_quota', 1_800_003_600_000));
  });
  it('6b: a rejected status with a stale reset is ignored', () => {
    expect(pick(['pf_aaaaaa'], {}, { rate_status: 'rejected', five_hour_resets_at: NOW - 5, seven_day_resets_at: NOW + 48 * H })).toEqual(ok('pf_aaaaaa'));
  });
  it('6c: allowed_warning never parks', () => {
    expect(pick(['pf_aaaaaa'], {}, { rate_status: 'allowed_warning', five_hour_utilization: 0.89 })).toEqual(ok('pf_aaaaaa'));
  });
  it('7: limit_until in the future parks the account', () => {
    expect(pick(['pf_aaaaaa'], {}, { limit_until: NOW + 1_800_000 })).toEqual(wait('waiting_quota', 1_800_001_800_000));
  });
  it('8a: the manual cap counts every profile of the account', () => {
    const sessions: Sess[] = [
      { profile_id: 'pf_aaaaaa', state: 'closed', started_at: NOW - 4 * H, exit_reason: 'exited' },
      { profile_id: 'pf_cccccc', state: 'closed', started_at: NOW - 2 * H, exit_reason: 'exited' },
      { profile_id: 'pf_aaaaaa', state: 'closed', started_at: NOW - 6 * H, exit_reason: 'exited' },
    ];
    expect(pick(['pf_aaaaaa', 'pf_cccccc'], { sessions }, { max_sessions_per_5h: 2 })).toEqual(wait('waiting_quota', 1_800_003_600_000));
  });
  it('8b: spawn_failed sessions do not count toward the cap', () => {
    const sessions: Sess[] = [
      { profile_id: 'pf_aaaaaa', state: 'closed', started_at: NOW - 4 * H, exit_reason: 'exited' },
      { profile_id: 'pf_aaaaaa', state: 'closed', started_at: NOW - 2 * H, exit_reason: 'spawn_failed' },
      { profile_id: 'pf_aaaaaa', state: 'closed', started_at: NOW - 6 * H, exit_reason: 'exited' },
    ];
    expect(pick(['pf_aaaaaa'], { sessions }, { max_sessions_per_5h: 2 })).toEqual(ok('pf_aaaaaa'));
  });
  it('9: no free slot gives waiting_slot', () => {
    expect(pick(['pf_aaaaaa'], { sessions: [running('pf_aaaaaa')] })).toEqual(wait('waiting_slot', null));
  });
  it('10: a disconnected account makes the profile ineligible', () => {
    expect(pick(['pf_aaaaaa'], {}, { state: 'disconnected' })).toEqual(wait('waiting_profile', null));
  });
  it('11: when every account is parked the earliest known reset is returned', () => {
    expect(pick(['pf_aaaaaa', 'pf_bbbbbb'], {}, { limit_until: NOW + 2 * H }, { limit_until: NOW + H })).toEqual(wait('waiting_quota', 1_800_003_600_000));
  });
  it('a disabled profile is not eligible', () => {
    const p = { ...(PF.pf_aaaaaa as Profile), state: 'disabled' as const };
    const r = pickProfile({ role: 'builder', builder_profile_id: null, profiles: [p], accounts: [account(A1)], sessions: [], disallowed_models: [], park_threshold: 0.9, window_ms: 18_000_000, now: NOW });
    expect(r).toEqual(wait('waiting_profile', null));
  });
  it('ended sessions do not occupy a slot but starting ones do', () => {
    const ended: Sess = { profile_id: 'pf_aaaaaa', state: 'ended', started_at: NOW - 10, exit_reason: 'exited' };
    expect(pick(['pf_aaaaaa'], { sessions: [ended] })).toEqual(ok('pf_aaaaaa'));
    const starting: Sess = { profile_id: 'pf_aaaaaa', state: 'starting', started_at: NOW - 10, exit_reason: null };
    expect(pick(['pf_aaaaaa'], { sessions: [starting] })).toEqual(wait('waiting_slot', null));
  });
  it('a parked account with unknown reset gives until null', () => {
    expect(pick(['pf_aaaaaa'], {}, { five_hour_utilization: 0.95 })).toEqual(wait('waiting_quota', null));
  });
});
