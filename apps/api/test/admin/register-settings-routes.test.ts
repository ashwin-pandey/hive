import { describe, it, expect } from 'vitest';
import { registerSettingsRoutes } from '../../src/admin/register-settings-routes';
import { makeDeps } from '../helpers/make-deps';
import { createFakeDb } from '../helpers/fake-db';
import { makeRouteApp } from '../helpers/route-app';
import { makeProfile, NOW } from '../helpers/rows';
import { fixtureBody } from '../helpers/fixtures';

const setup = async (extra: Record<string, unknown> = {}) => {
  const deps = makeDeps({ db: createFakeDb(extra) });
  return { deps, app: await makeRouteApp(deps, registerSettingsRoutes) };
};
const put = (app: any, payload: unknown) => app.inject({ method: 'PUT', url: '/v1/settings', payload });

describe('GET /v1/settings', () => {
  it('returns all settings with defaults applied (the fixture body)', async () => {
    const { app } = await setup();
    expect((await app.inject({ url: '/v1/settings' })).json()).toEqual(fixtureBody('running', 'getSettings'));
  });
});

describe('PUT /v1/settings', () => {
  it('updates only the given keys, writes one setting.changed per key, and returns all settings', async () => {
    const { deps, app } = await setup();
    const res = await put(app, { park_threshold: 0.8, fast_test: ['pnpm', 'test'] });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ ...fixtureBody('running', 'getSettings'), park_threshold: 0.8, fast_test: ['pnpm', 'test'] });
    expect(deps.db.state.events).toEqual([
      { id: 1, run_id: null, task_id: null, session_id: null, ts: NOW, kind: 'setting.changed', payload: { key: 'park_threshold', value: 0.8 } },
      { id: 2, run_id: null, task_id: null, session_id: null, ts: NOW, kind: 'setting.changed', payload: { key: 'fast_test', value: ['pnpm', 'test'] } },
    ]);
    expect(deps.db.txCount).toBe(1);
  });
  it('accepts fast_test null, false booleans and disallowed_models []', async () => {
    const { app } = await setup();
    const res = await put(app, { fast_test: null, pause_run_on_limit: false, disallowed_models: [] });
    expect(res.statusCode).toBe(200);
  });
  it('422 disallowed_model when an active profile uses a model that would be listed; a disabled profile does not block', async () => {
    const { deps, app } = await setup({ profiles: [makeProfile({ model: 'opus' })] });
    const res = await put(app, { disallowed_models: ['opus'] });
    expect(res.statusCode).toBe(422);
    expect(res.json().code).toBe('disallowed_model');
    expect(deps.db.state.events).toEqual([]);
    const { app: app2 } = await setup({ profiles: [makeProfile({ model: 'opus', state: 'disabled' })] });
    expect((await put(app2, { disallowed_models: ['opus'] })).statusCode).toBe(200);
  });
  it('422 validation_failed for out-of-range values, an empty body or unknown keys', async () => {
    const { deps, app } = await setup();
    for (const p of [{}, { park_threshold: 0.05 }, { park_threshold: 1.1 }, { global_max_parallel: 0 }, { global_max_parallel: 33 }, { memory_last_n: 201 },
      { retention_days: 0 }, { run_budget_base: -1 }, { fast_test: [] }, { fast_test: 'pnpm test' }, { git_user_email: 'ab' }, { git_user_name: '' },
      { disallowed_models: ['bad model!'] }, { nonsense: 1 }]) {
      expect((await put(app, p)).statusCode).toBe(422);
    }
    expect(deps.db.state.events).toEqual([]);
  });
});
