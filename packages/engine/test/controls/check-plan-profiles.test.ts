import { describe, it, expect } from 'vitest';
import { createFakeTables } from '../../src/testing/fake-tables';
import { createFakeDb } from '../../src/testing/fake-db';
import { seedWorld } from '../../src/testing/seed';
import { checkPlanProfiles } from '../../src/controls/check-plan-profiles';

function input(tweak: (db: ReturnType<typeof createFakeDb>) => void = () => undefined, disallowed: string[] = []) {
  const db = createFakeDb(createFakeTables());
  seedWorld(db);
  tweak(db);
  return { profiles: [...db.tables.profiles.values()], accounts: [...db.tables.accounts.values()], disallowed_models: disallowed };
}
describe('checkPlanProfiles', () => {
  it('no problem with the seeded world (two builder+qa profiles)', () => {
    expect(checkPlanProfiles(input())).toEqual([]);
  });
  it('no usable builder profile and no usable qa profile when nothing exists', () => {
    expect(checkPlanProfiles({ profiles: [], accounts: [], disallowed_models: [] })).toEqual(['no usable builder profile', 'no usable qa profile']);
  });
  it('a profile counts only when active, on a connected account and with a model that is not disallowed', () => {
    expect(checkPlanProfiles(input((db) => { db.tables.profiles.get('pf_000001')!.state = 'disabled'; }))).toEqual(['qa profile must differ from the builder profile']);
    expect(checkPlanProfiles(input((db) => { db.tables.accounts.get('a_000002')!.state = 'disconnected'; }))).toEqual(['qa profile must differ from the builder profile']);
    expect(checkPlanProfiles(input(() => undefined, ['haiku']))).toEqual(['qa profile must differ from the builder profile']);
    expect(checkPlanProfiles(input(() => undefined, ['haiku', 'sonnet']))).toEqual(['no usable builder profile', 'no usable qa profile']);
  });
  it('a profile with only the builder role gives no usable qa profile', () => {
    const r = checkPlanProfiles(input((db) => { db.tables.profiles.get('pf_000001')!.roles = ['builder']; db.tables.profiles.get('pf_000002')!.roles = ['builder']; }));
    expect(r).toEqual(['no usable qa profile']);
  });
  it('one builder+qa profile alone violates independence', () => {
    expect(checkPlanProfiles(input((db) => { db.tables.profiles.delete('pf_000002'); }))).toEqual(['qa profile must differ from the builder profile']);
  });
});
