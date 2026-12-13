import { describe, expect, it } from 'vitest';
import { createAdminApi } from '../../src/api/admin-api';
import { createRequester } from '../../src/api/request';
import { makeFakeFetch } from '../helpers/fake-fetch';
import { fixtureBody } from '../helpers/fixtures';

function setup(extra: Parameters<typeof makeFakeFetch>[1] = {}) {
  const fake = makeFakeFetch('running', extra);
  return { fake, api: createAdminApi(createRequester(fake.fetch)) };
}

describe('createAdminApi reads', () => {
  it('listEvents with limit 1 returns newest_id', async () => {
    const { fake, api } = setup();
    const h = await api.listEvents({ limit: 1 });
    expect(h.newest_id).toBe(40);
    expect(fake.calls[0]?.url).toBe('/v1/events?limit=1');
  });
  it('listEvents orders limit, after, run_id', async () => {
    const { fake, api } = setup();
    await api.listEvents({ limit: 10, after: 5, run_id: 'r-4kx9m2' }).catch(() => undefined);
    expect(fake.calls[0]?.url).toBe('/v1/events?limit=10&after=5&run_id=r-4kx9m2');
  });
  it('github status, settings, accounts, profiles', async () => {
    const { fake, api } = setup();
    expect((await api.getGithubStatus()).ok).toBe(true);
    expect((await api.getSettings()).global_max_parallel).toBe(4);
    expect((await api.listAccounts({ limit: 200 })).items[0]?.label).toBe('work');
    expect((await api.listProfiles('a_4kx9m2', { limit: 200 })).items).toHaveLength(2);
    expect(fake.calls.map((c) => c.url)).toEqual(['/v1/github/status', '/v1/settings', '/v1/accounts?limit=200', '/v1/accounts/a_4kx9m2/profiles?limit=200']);
  });
  it('getRepoPolicy splits owner and repo into the path', async () => {
    const { fake, api } = setup({ 'GET /v1/repo-policies/solarsquare/itt-api': { status: 200, body: { repo: 'solarsquare/itt-api', require_ticket: true, test_argv: null, updated_at: null } } });
    expect((await api.getRepoPolicy('solarsquare', 'itt-api')).require_ticket).toBe(true);
    expect(fake.calls[0]?.url).toBe('/v1/repo-policies/solarsquare/itt-api');
  });
});

describe('createAdminApi writes', () => {
  const account = fixtureBody('running', 'listAccounts').items[0];
  const profile = fixtureBody('running', 'listProfiles').items[0];
  it('createAccount, patchAccount, deleteAccount', async () => {
    const { fake, api } = setup({
      'POST /v1/accounts': { status: 201, body: account },
      'PATCH /v1/accounts/a_4kx9m2': { status: 200, body: account },
      'DELETE /v1/accounts/a_4kx9m2': { status: 204 },
    });
    await api.createAccount({ provider: 'claude_code', label: 'work' });
    await api.patchAccount('a_4kx9m2', { state: 'disabled' });
    expect(await api.deleteAccount('a_4kx9m2')).toBeUndefined();
    expect(fake.calls.map((c) => [c.method, c.body])).toEqual([
      ['POST', { provider: 'claude_code', label: 'work' }], ['PATCH', { state: 'disabled' }], ['DELETE', undefined],
    ]);
  });
  it('createProfile, patchProfile, deleteProfile', async () => {
    const { fake, api } = setup({
      'POST /v1/accounts/a_4kx9m2/profiles': { status: 201, body: profile },
      'PATCH /v1/profiles/pf_7bq2zc': { status: 200, body: profile },
      'DELETE /v1/profiles/pf_7bq2zc': { status: 204 },
    });
    await api.createProfile('a_4kx9m2', { label: 'p', model: 'sonnet', roles: ['builder'], max_parallel: 1 });
    await api.patchProfile('pf_7bq2zc', { state: 'disabled' });
    await api.deleteProfile('pf_7bq2zc');
    expect(fake.calls.map((c) => c.url)).toEqual(['/v1/accounts/a_4kx9m2/profiles', '/v1/profiles/pf_7bq2zc', '/v1/profiles/pf_7bq2zc']);
  });
  it('putSettings sends the partial body', async () => {
    const settings = fixtureBody('running', 'getSettings');
    const { fake, api } = setup({ 'PUT /v1/settings': { status: 200, body: { ...settings, global_max_parallel: 8 } } });
    const out = await api.putSettings({ global_max_parallel: 8 });
    expect(out.global_max_parallel).toBe(8);
    expect(fake.calls[0]?.body).toEqual({ global_max_parallel: 8 });
  });
});
