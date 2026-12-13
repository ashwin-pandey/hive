import { describe, it, expect } from 'vitest';
import { registerRepoPolicyRoutes } from '../../src/admin/register-repo-policy-routes';
import { makeDeps } from '../helpers/make-deps';
import { createFakeDb } from '../helpers/fake-db';
import { makeRouteApp } from '../helpers/route-app';
import { NOW } from '../helpers/rows';

const setup = async (repoPolicies: any[] = []) => {
  const deps = makeDeps({ db: createFakeDb({ repoPolicies }) });
  return { deps, app: await makeRouteApp(deps, registerRepoPolicyRoutes) };
};

describe('GET /v1/repo-policies/:owner/:repo', () => {
  it('defaults: require_ticket true for owner solarsquare, false otherwise, updated_at null', async () => {
    const { app } = await setup();
    expect((await app.inject({ url: '/v1/repo-policies/solarsquare/itt-api' })).json()).toEqual({ repo: 'solarsquare/itt-api', require_ticket: true, test_argv: null, updated_at: null });
    expect((await app.inject({ url: '/v1/repo-policies/acme/web' })).json()).toEqual({ repo: 'acme/web', require_ticket: false, test_argv: null, updated_at: null });
  });
  it('returns the stored policy with an ISO updated_at', async () => {
    const { app } = await setup([{ repo: 'acme/web', require_ticket: true, test_argv: ['pnpm', 'test'], updated_at: NOW }]);
    expect((await app.inject({ url: '/v1/repo-policies/acme/web' })).json()).toEqual({ repo: 'acme/web', require_ticket: true, test_argv: ['pnpm', 'test'], updated_at: '2026-12-13T09:15:30.000Z' });
  });
  it('422 validation_failed for an owner or repo with illegal characters', async () => {
    const { app } = await setup();
    const res = await app.inject({ url: '/v1/repo-policies/ac%20me/web' });
    expect(res.statusCode).toBe(422);
    expect(res.json().fields[0].field).toBe('owner');
    expect((await app.inject({ url: '/v1/repo-policies/acme/we%24b' })).json().fields[0].field).toBe('repo');
  });
});

describe('PUT /v1/repo-policies/:owner/:repo', () => {
  it('stores the policy with updated_at now and returns it', async () => {
    const { deps, app } = await setup();
    const res = await app.inject({ method: 'PUT', url: '/v1/repo-policies/acme/web', payload: { require_ticket: true, test_argv: ['pnpm', 'test'] } });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ repo: 'acme/web', require_ticket: true, test_argv: ['pnpm', 'test'], updated_at: '2026-12-13T09:15:30.000Z' });
    expect(deps.db.state.repoPolicies).toEqual([{ repo: 'acme/web', require_ticket: true, test_argv: ['pnpm', 'test'], updated_at: NOW }]);
  });
  it('replaces an existing policy and accepts test_argv null', async () => {
    const { deps, app } = await setup([{ repo: 'acme/web', require_ticket: true, test_argv: ['x'], updated_at: 1 }]);
    await app.inject({ method: 'PUT', url: '/v1/repo-policies/acme/web', payload: { require_ticket: false, test_argv: null } });
    expect(deps.db.state.repoPolicies).toEqual([{ repo: 'acme/web', require_ticket: false, test_argv: null, updated_at: NOW }]);
  });
  it('422 for a missing key, an empty argv, a string argv or unknown keys', async () => {
    const { app } = await setup();
    for (const p of [{ require_ticket: true }, { test_argv: null }, { require_ticket: true, test_argv: [] }, { require_ticket: true, test_argv: 'pnpm test' }, { require_ticket: true, test_argv: null, x: 1 }]) {
      expect((await app.inject({ method: 'PUT', url: '/v1/repo-policies/acme/web', payload: p })).statusCode).toBe(422);
    }
  });
});
