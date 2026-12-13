import { describe, it, expect } from 'vitest';
import { toApiAccount, toApiPlan, toApiProfile, toApiRepoPolicy } from '../../src/views/admin-views';
import { fixtureBody, rowFromApi } from '../helpers/fixtures';

describe('admin views', () => {
  it('toApiAccount converts the five timestamp fields', () => {
    const api = fixtureBody('running', 'listAccounts').items[0];
    const row = rowFromApi(api, ['limit_until', 'five_hour_resets_at', 'seven_day_resets_at', 'rate_updated_at', 'created_at']);
    expect(toApiAccount(row as any)).toEqual(api);
  });
  it('toApiProfile converts created_at', () => {
    const api = fixtureBody('running', 'listProfiles').items[0];
    expect(toApiProfile(rowFromApi(api, ['created_at']) as any)).toEqual(api);
  });
  it('toApiPlan converts created_at and approved_at and keeps body untouched', () => {
    const body = { tasks: [] };
    const v = toApiPlan({ id: 'r-4kx9m2.v1', run_id: 'r-4kx9m2', version: 1, body, created_at: 1797153330000, approved_at: null } as any);
    expect(v).toEqual({ id: 'r-4kx9m2.v1', run_id: 'r-4kx9m2', version: 1, body, created_at: '2026-12-13T09:15:30.000Z', approved_at: null });
  });
  it('toApiRepoPolicy keeps updated_at null and converts a number', () => {
    expect(toApiRepoPolicy({ repo: 'a/b', require_ticket: false, test_argv: null, updated_at: null } as any).updated_at).toBeNull();
    expect(toApiRepoPolicy({ repo: 'a/b', require_ticket: true, test_argv: ['pnpm', 'test'], updated_at: 1797153330000 }).updated_at).toBe('2026-12-13T09:15:30.000Z');
  });
});
