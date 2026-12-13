import { describe, it, expect } from 'vitest';
import { registerProfileChangeRoutes } from '../../src/admin/register-profile-change-routes';
import { makeDeps } from '../helpers/make-deps';
import { createFakeDb } from '../helpers/fake-db';
import { makeRouteApp } from '../helpers/route-app';
import { makeAccount, makeProfile, makeSession, NOW } from '../helpers/rows';

const setup = async (extra: Record<string, unknown> = {}, disallowed: string[] = []) => {
  const db = createFakeDb({ accounts: [makeAccount()], profiles: [makeProfile(), makeProfile({ id: 'pf_bbbbbb', label: 'second' })], ...extra });
  db.state.settings.disallowed_models = disallowed;
  const deps = makeDeps({ db });
  return { deps, app: await makeRouteApp(deps, registerProfileChangeRoutes) };
};
const patch = (app: any, payload: unknown, id = 'pf_7bq2zc') => app.inject({ method: 'PATCH', url: '/v1/profiles/' + id, payload });

describe('PATCH /v1/profiles/:profileId', () => {
  it('changes the given fields, writes profile.changed updated, returns the profile', async () => {
    const { deps, app } = await setup();
    const res = await patch(app, { label: 'renamed', model: 'haiku', roles: ['qa'], max_parallel: 2, state: 'disabled' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ id: 'pf_7bq2zc', label: 'renamed', model: 'haiku', roles: ['qa'], max_parallel: 2, state: 'disabled' });
    expect(deps.db.state.events).toEqual([{ id: 1, run_id: null, task_id: null, session_id: null, ts: NOW, kind: 'profile.changed', payload: { profile_id: 'pf_7bq2zc', account_id: 'a_4kx9m2', change: 'updated' } }]);
  });
  it('422 disallowed_model when changing to a disallowed model', async () => {
    const { app } = await setup({}, ['opus']);
    const res = await patch(app, { model: 'opus' });
    expect(res.statusCode).toBe(422);
    expect(res.json().code).toBe('disallowed_model');
  });
  it('409 for a label used by another profile of the same account; the own label is fine', async () => {
    const { app } = await setup();
    expect((await patch(app, { label: 'second' })).statusCode).toBe(409);
    expect((await patch(app, { label: 'planner-build' })).statusCode).toBe(200);
  });
  it('422 for {}, duplicate roles or unknown keys; 404 for an unknown profile; 422 for a malformed id', async () => {
    const { app } = await setup();
    for (const p of [{}, { roles: ['qa', 'qa'] }, { roles: [] }, { account_id: 'a_x' }, { state: 'gone' }]) expect((await patch(app, p)).statusCode).toBe(422);
    expect((await patch(app, { label: 'x' }, 'pf_zzzzzz')).statusCode).toBe(404);
    expect((await patch(app, { label: 'x' }, 'bad')).statusCode).toBe(422);
  });
});

describe('DELETE /v1/profiles/:profileId', () => {
  it('deletes a profile without sessions: 204 and profile.changed deleted', async () => {
    const { deps, app } = await setup();
    const res = await app.inject({ method: 'DELETE', url: '/v1/profiles/pf_bbbbbb' });
    expect(res.statusCode).toBe(204);
    expect(res.body).toBe('');
    expect(deps.db.state.profiles.map((p: any) => p.id)).toEqual(['pf_7bq2zc']);
    expect(deps.db.state.events[0]).toMatchObject({ kind: 'profile.changed', payload: { profile_id: 'pf_bbbbbb', account_id: 'a_4kx9m2', change: 'deleted' } });
  });
  it('409 conflict_state when any session (live or finished) refers to the profile', async () => {
    for (const state of ['running', 'closed']) {
      const { deps, app } = await setup({ sessions: [makeSession({ profile_id: 'pf_bbbbbb', state })] });
      const res = await app.inject({ method: 'DELETE', url: '/v1/profiles/pf_bbbbbb' });
      expect(res.statusCode).toBe(409);
      expect(res.json().code).toBe('conflict_state');
      expect(deps.db.state.profiles.length).toBe(2);
    }
  });
  it('404 for an unknown profile', async () => {
    const { app } = await setup();
    expect((await app.inject({ method: 'DELETE', url: '/v1/profiles/pf_zzzzzz' })).statusCode).toBe(404);
  });
});
