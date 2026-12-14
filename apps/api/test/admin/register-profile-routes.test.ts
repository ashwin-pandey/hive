import { describe, it, expect } from 'vitest';
import { registerProfileRoutes } from '../../src/admin/register-profile-routes';
import { makeDeps } from '../helpers/make-deps';
import { createFakeDb } from '../helpers/fake-db';
import { makeRouteApp } from '../helpers/route-app';
import { makeAccount, makeProfile, NOW } from '../helpers/rows';

const setup = async (profiles: any[] = [], disallowed: string[] = []) => {
  const db = createFakeDb({ accounts: [makeAccount()], profiles });
  db.state.settings.disallowed_models = disallowed;
  const deps = makeDeps({ db });
  return { deps, app: await makeRouteApp(deps, registerProfileRoutes) };
};
const create = (app: any, payload: unknown, account = 'a_4kx9m2') => app.inject({ method: 'POST', url: `/v1/accounts/${account}/profiles`, payload });

describe('GET /v1/accounts/:accountId/profiles', () => {
  it('lists only the profiles of that account, created_at ascending', async () => {
    const { app } = await setup([makeProfile({ id: 'pf_bbbbbb', label: 'b', created_at: NOW - 1 }), makeProfile({ id: 'pf_aaaaaa', label: 'a', created_at: NOW - 9 }), makeProfile({ id: 'pf_cccccc', label: 'c', account_id: 'a_other1' })]);
    const body = (await app.inject({ url: '/v1/accounts/a_4kx9m2/profiles' })).json();
    expect(body.items.map((p: any) => p.id)).toEqual(['pf_aaaaaa', 'pf_bbbbbb']);
    expect(body.total).toBe(2);
  });
  it('404 for an unknown account', async () => {
    const { app } = await setup();
    expect((await app.inject({ url: '/v1/accounts/a_zzzzzz/profiles' })).statusCode).toBe(404);
  });
});

describe('POST /v1/accounts/:accountId/profiles', () => {
  it('creates an active profile with max_parallel 1 by default, writes profile.changed, answers 201 with Location', async () => {
    const { deps, app } = await setup();
    const res = await create(app, { label: 'qa-haiku', model: 'haiku', roles: ['qa'] });
    expect(res.statusCode).toBe(201);
    expect(res.headers.location).toBe('/v1/profiles/pf_012345');
    expect(res.json()).toEqual({ id: 'pf_012345', account_id: 'a_4kx9m2', label: 'qa-haiku', model: 'haiku', roles: ['qa'], max_parallel: 1, state: 'active', created_at: '2026-12-13T09:15:30.000Z' });
    expect(deps.db.state.events).toEqual([{ id: 1, run_id: null, task_id: null, session_id: null, ts: NOW, kind: 'profile.changed', payload: { profile_id: 'pf_012345', account_id: 'a_4kx9m2', change: 'created' } }]);
  });
  it('uses the given max_parallel', async () => {
    const { app } = await setup();
    expect((await create(app, { label: 'x', model: 'sonnet', roles: ['builder', 'qa'], max_parallel: 3 })).json().max_parallel).toBe(3);
  });
  it('422 disallowed_model when the model is in the disallowed_models setting', async () => {
    const { deps, app } = await setup([], ['opus']);
    const res = await create(app, { label: 'x', model: 'opus', roles: ['builder'] });
    expect(res.statusCode).toBe(422);
    expect(res.json()).toMatchObject({ code: 'disallowed_model', fields: [{ field: 'model' }] });
    expect(deps.db.state.profiles).toEqual([]);
  });
  it('409 conflict_state for a label already used on the account (same label on another account is fine)', async () => {
    const { app } = await setup([makeProfile({ label: 'dup' })]);
    const res = await create(app, { label: 'dup', model: 'haiku', roles: ['qa'] });
    expect(res.statusCode).toBe(409);
    expect(res.json().code).toBe('conflict_state');
    const other = makeProfile({ id: 'pf_zzzzzz', label: 'dup', account_id: 'a_other1' });
    const { app: app2 } = await setup([other]);
    expect((await create(app2, { label: 'dup', model: 'haiku', roles: ['qa'] })).statusCode).toBe(201);
  });
  it('422 validation_failed for empty or duplicate roles, a bad model or role, max_parallel 0, unknown keys', async () => {
    const { app } = await setup();
    for (const p of [
      { label: 'x', model: 'haiku', roles: [] }, { label: 'x', model: 'haiku', roles: ['qa', 'qa'] }, { label: 'x', model: 'gpt', roles: ['qa'] },
      { label: 'x', model: 'haiku', roles: ['boss'] }, { label: 'x', model: 'haiku', roles: ['qa'], max_parallel: 0 },
      { label: 'x', model: 'haiku', roles: ['qa'], state: 'active' }, { model: 'haiku', roles: ['qa'] },
    ]) expect((await create(app, p)).statusCode).toBe(422);
  });
  it('404 for an unknown account', async () => {
    const { app } = await setup();
    expect((await create(app, { label: 'x', model: 'haiku', roles: ['qa'] }, 'a_zzzzzz')).statusCode).toBe(404);
  });
});

describe('model validation per provider', () => {
  const withAccounts = async () => {
    const db = createFakeDb({ accounts: [makeAccount(), makeAccount({ id: 'a_agy111', label: 'g', provider: 'antigravity' }), makeAccount({ id: 'a_cdx111', label: 'c', provider: 'codex' })], profiles: [] });
    const deps = makeDeps({ db });
    return makeRouteApp(deps, registerProfileRoutes);
  };
  it('Antigravity and Codex accept their own model ids', async () => {
    const app = await withAccounts();
    expect((await create(app, { label: 'p', model: 'gemini-4-carbon-high', roles: ['builder'] }, 'a_agy111')).statusCode).toBe(201);
    const res = await create(app, { label: 'p', model: 'gpt-5-codex', roles: ['qa'] }, 'a_cdx111');
    expect(res.statusCode).toBe(201);
    expect(res.json().model).toBe('gpt-5-codex');
  });
  it('Claude accounts only accept the Claude aliases', async () => {
    const app = await withAccounts();
    const res = await create(app, { label: 'p', model: 'gemini-4-carbon-high', roles: ['builder'] });
    expect(res.statusCode).toBe(422);
    expect(JSON.stringify(res.json())).toContain('not a model for provider claude_code');
    expect((await create(app, { label: 'p', model: 'sonnet', roles: ['builder'] })).statusCode).toBe(201);
  });
  it('rejects a model id with spaces or shell characters', async () => {
    const app = await withAccounts();
    for (const model of ['gpt 5', 'x;rm', '', '-flag']) {
      expect((await create(app, { label: 'p', model, roles: ['builder'] }, 'a_cdx111')).statusCode).toBe(422);
    }
  });
});
