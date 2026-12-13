import { describe, it, expect } from 'vitest';
import { registerAccountChangeRoutes } from '../../src/admin/register-account-change-routes';
import { makeDeps } from '../helpers/make-deps';
import { createFakeDb } from '../helpers/fake-db';
import { makeRouteApp } from '../helpers/route-app';
import { makeAccount, makeProfile, NOW } from '../helpers/rows';

const setup = async (extra: Record<string, unknown> = {}) => {
  const deps = makeDeps({ db: createFakeDb({ accounts: [makeAccount(), makeAccount({ id: 'a_bbbbbb', label: 'other' })], ...extra }) });
  return { deps, app: await makeRouteApp(deps, registerAccountChangeRoutes) };
};
const patch = (app: any, payload: unknown, id = 'a_4kx9m2') => app.inject({ method: 'PATCH', url: '/v1/accounts/' + id, payload });

describe('PATCH /v1/accounts/:accountId', () => {
  it('changes label, state and cap, writes account.changed updated, returns the account', async () => {
    const { deps, app } = await setup();
    const res = await patch(app, { label: 'renamed', state: 'disabled', max_sessions_per_5h: 25 });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ id: 'a_4kx9m2', label: 'renamed', state: 'disabled', max_sessions_per_5h: 25 });
    expect(deps.db.state.events).toEqual([{ id: 1, run_id: null, task_id: null, session_id: null, ts: NOW, kind: 'account.changed', payload: { account_id: 'a_4kx9m2', change: 'updated' } }]);
  });
  it('a null max_sessions_per_5h clears the cap; only the given keys change', async () => {
    const { deps, app } = await setup();
    deps.db.state.accounts[0].max_sessions_per_5h = 10;
    const res = await patch(app, { max_sessions_per_5h: null });
    expect(res.json()).toMatchObject({ label: 'work', state: 'connected', max_sessions_per_5h: null });
  });
  it('keeping the same label is allowed; a label used by another account is 409', async () => {
    const { app } = await setup();
    expect((await patch(app, { label: 'work' })).statusCode).toBe(200);
    const res = await patch(app, { label: 'other' });
    expect(res.statusCode).toBe(409);
    expect(res.json().code).toBe('conflict_state');
  });
  it('422 for an empty object, a bad state, or unknown keys; 404 for an unknown account; 422 for a malformed id', async () => {
    const { app } = await setup();
    for (const p of [{}, { state: 'gone' }, { id: 'x' }, { max_sessions_per_5h: 0 }]) expect((await patch(app, p)).statusCode).toBe(422);
    expect((await patch(app, { label: 'x' }, 'a_zzzzzz')).statusCode).toBe(404);
    expect((await patch(app, { label: 'x' }, 'bad')).statusCode).toBe(422);
  });
});

describe('DELETE /v1/accounts/:accountId', () => {
  it('deletes an account without profiles: 204, empty body, account.changed deleted', async () => {
    const { deps, app } = await setup();
    const res = await app.inject({ method: 'DELETE', url: '/v1/accounts/a_bbbbbb' });
    expect(res.statusCode).toBe(204);
    expect(res.body).toBe('');
    expect(deps.db.state.accounts.map((a: any) => a.id)).toEqual(['a_4kx9m2']);
    expect(deps.db.state.events[0]).toMatchObject({ kind: 'account.changed', payload: { account_id: 'a_bbbbbb', change: 'deleted' } });
  });
  it('409 conflict_state while the account still has profiles', async () => {
    const { deps, app } = await setup({ profiles: [makeProfile()] });
    const res = await app.inject({ method: 'DELETE', url: '/v1/accounts/a_4kx9m2' });
    expect(res.statusCode).toBe(409);
    expect(res.json().code).toBe('conflict_state');
    expect(deps.db.state.accounts.length).toBe(2);
  });
  it('404 for an unknown account', async () => {
    const { app } = await setup();
    expect((await app.inject({ method: 'DELETE', url: '/v1/accounts/a_zzzzzz' })).statusCode).toBe(404);
  });
});
