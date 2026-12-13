import { describe, expect, it } from 'vitest';
import { makeEvent } from '../../helpers/make-event';
import { stateFromFixture } from '../../helpers/state-from-fixture';
import { initialState } from '../../../src/state/initial-state';
import { settingChanged } from '../../../src/state/rules/setting-changed';
import { accountChanged } from '../../../src/state/rules/account-changed';
import { profileChanged } from '../../../src/state/rules/profile-changed';

const A = 'a_4kx9m2';

describe('settingChanged', () => {
  it('sets one key on loaded settings', () => {
    const s = settingChanged(stateFromFixture('running'), makeEvent({ run_id: null, kind: 'setting.changed', payload: { key: 'global_max_parallel', value: 8 } }));
    expect(s.settings?.global_max_parallel).toBe(8);
    expect(s.settings?.pause_run_on_limit).toBe(false);
  });
  it('accepts array and null values', () => {
    let s = settingChanged(stateFromFixture('running'), makeEvent({ run_id: null, kind: 'setting.changed', payload: { key: 'disallowed_models', value: ['opus'] } }));
    expect(s.settings?.disallowed_models).toEqual(['opus']);
    s = settingChanged(s, makeEvent({ run_id: null, kind: 'setting.changed', payload: { key: 'fast_test', value: null } }));
    expect(s.settings?.fast_test).toBeNull();
  });
  it('ignores events while settings are not loaded', () => {
    const base = initialState();
    expect(settingChanged(base, makeEvent({ run_id: null, kind: 'setting.changed', payload: { key: 'global_max_parallel', value: 2 } }))).toBe(base);
  });
});

describe('accountChanged', () => {
  const ev = (change: string, account = A) => makeEvent({ run_id: null, kind: 'account.changed', payload: { account_id: account, change } });
  it('removes the account and all its profiles when deleted', () => {
    const s = accountChanged(stateFromFixture('running'), ev('deleted'));
    expect(s.accounts).toEqual({});
    expect(s.profiles).toEqual({});
  });
  it('keeps profiles of other accounts when deleted', () => {
    const base = stateFromFixture('running');
    const other = { ...base.profiles['pf_7bq2zc']!, id: 'pf_aaaaaa', account_id: 'a_other1' };
    const s = accountChanged({ ...base, profiles: { ...base.profiles, pf_aaaaaa: other } }, ev('deleted'));
    expect(Object.keys(s.profiles)).toEqual(['pf_aaaaaa']);
  });
  it('queues accounts and profiles refetches on created and updated', () => {
    for (const change of ['created', 'updated']) {
      const s = accountChanged(stateFromFixture('running'), ev(change));
      expect(s.pending).toEqual([{ kind: 'accounts' }, { kind: 'profiles', id: A }]);
      expect(s.accounts[A]).toBeDefined();
    }
  });
});

describe('profileChanged', () => {
  const ev = (change: string) => makeEvent({ run_id: null, kind: 'profile.changed', payload: { profile_id: 'pf_7bq2zc', account_id: A, change } });
  it('removes the profile when deleted', () => {
    const s = profileChanged(stateFromFixture('running'), ev('deleted'));
    expect(Object.keys(s.profiles)).toEqual(['pf_9c3dxe']);
  });
  it('queues a profiles refetch for the account otherwise', () => {
    expect(profileChanged(stateFromFixture('running'), ev('created')).pending).toEqual([{ kind: 'profiles', id: A }]);
  });
  it('deleting an unknown profile changes nothing visible', () => {
    const s = profileChanged(initialState(), makeEvent({ run_id: null, kind: 'profile.changed', payload: { profile_id: 'pf_zzzzzz', account_id: A, change: 'deleted' } }));
    expect(s.profiles).toEqual({});
  });
});
