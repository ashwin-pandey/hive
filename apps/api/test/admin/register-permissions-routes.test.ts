import { describe, it, expect } from 'vitest';
import { registerPermissionsRoutes } from '../../src/admin/register-permissions-routes';
import type { PermissionsStore, PermissionsView } from '../../src/api-deps';
import { makeDeps } from '../helpers/make-deps';
import { makeRouteApp } from '../helpers/route-app';

class Bad extends Error { override name = 'PermissionsError'; field = 'custom'; }
function fakeStore(): PermissionsStore {
  let off: string[] = [];
  let custom: string[] = [];
  let def: 'strict' | 'standard' = 'standard';
  const view = (): PermissionsView => ({ groups: [{ id: 'make', label: 'Make', description: 'd', rules: ['Bash(make test*)'], enabled: !off.includes('make') }], custom, default_preset: def });
  return {
    get: view,
    async set(i) { if (i.custom.some((c) => c.includes('bad'))) throw new Bad('nope'); off = i.disabled_groups; custom = i.custom; def = i.default_preset ?? def; return view(); },
    async reset() { off = []; custom = []; return view(); },
  };
}
const setup = async (store?: PermissionsStore) => makeRouteApp(makeDeps(store ? { permissions: store } : {}), registerPermissionsRoutes);

describe('permissions routes', () => {
  it('GET returns the groups, PUT saves, DELETE resets', async () => {
    const app = await setup(fakeStore());
    expect((await app.inject({ url: '/v1/permissions' })).json().groups[0].enabled).toBe(true);
    const put = await app.inject({ method: 'PUT', url: '/v1/permissions', payload: { disabled_groups: ['make'], custom: ['Bash(x*)'] } });
    expect(put.statusCode).toBe(200);
    expect(put.json()).toMatchObject({ custom: ['Bash(x*)'], groups: [{ enabled: false }] });
    expect((await app.inject({ method: 'DELETE', url: '/v1/permissions' })).json().custom).toEqual([]);
  });
  it('saves a default preset and rejects an unknown one', async () => {
    const app = await setup(fakeStore());
    const ok = await app.inject({ method: 'PUT', url: '/v1/permissions', payload: { disabled_groups: [], custom: [], default_preset: 'strict' } });
    expect(ok.json().default_preset).toBe('strict');
    expect((await app.inject({ method: 'PUT', url: '/v1/permissions', payload: { disabled_groups: [], custom: [], default_preset: 'open' } })).statusCode).toBe(422);
  });
  it('PUT with an invalid rule is 422 naming the field; a malformed body is 422 too', async () => {
    const app = await setup(fakeStore());
    const bad = await app.inject({ method: 'PUT', url: '/v1/permissions', payload: { disabled_groups: [], custom: ['bad'] } });
    expect(bad.statusCode).toBe(422);
    expect(bad.json().fields[0]).toEqual({ field: 'custom', message: 'nope' });
    expect((await app.inject({ method: 'PUT', url: '/v1/permissions', payload: { nope: 1 } })).statusCode).toBe(422);
  });
  it('404 when the service has no permissions store', async () => {
    expect((await (await setup()).inject({ url: '/v1/permissions' })).statusCode).toBe(404);
  });
});
