import { describe, it, expect } from 'vitest';
import { registerAccountRoutes } from '../../src/admin/register-account-routes';
import { makeDeps } from '../helpers/make-deps';
import { createFakeDb } from '../helpers/fake-db';
import { makeRouteApp } from '../helpers/route-app';
import { makeAccount, NOW } from '../helpers/rows';

const setup = async (accounts: any[] = []) => {
  const deps = makeDeps({ db: createFakeDb({ accounts }) });
  return { deps, app: await makeRouteApp(deps, registerAccountRoutes) };
};
const create = (app: any, payload: unknown) => app.inject({ method: 'POST', url: '/v1/accounts', payload });

describe('GET /v1/accounts', () => {
  it('lists accounts created_at ascending with ISO timestamps', async () => {
    const { app } = await setup([makeAccount({ id: 'a_bbbbbb', label: 'b', created_at: NOW - 1 }), makeAccount({ id: 'a_aaaaaa', label: 'a', created_at: NOW - 5, limit_until: NOW })]);
    const body = (await app.inject({ url: '/v1/accounts' })).json();
    expect(body.items.map((a: any) => a.id)).toEqual(['a_aaaaaa', 'a_bbbbbb']);
    expect(body.items[0].limit_until).toBe('2026-12-13T09:15:30.000Z');
    expect([body.total, body.limit, body.offset]).toEqual([2, 50, 0]);
  });
  it('422 for limit 0', async () => {
    const { app } = await setup();
    expect((await app.inject({ url: '/v1/accounts?limit=0' })).statusCode).toBe(422);
  });
});

describe('custom command validation', () => {
  const withResolver = async (resolve: (n: string) => Promise<{ ok: true } | { ok: false; error: string }>) => {
    const deps = makeDeps({ db: createFakeDb(), resolveCommand: resolve } as never);
    return makeRouteApp(deps, registerAccountRoutes);
  };
  it('rejects a command that is neither an executable nor an alias, with the reason on the command field', async () => {
    const app = await withResolver(async () => ({ ok: false, error: 'nope is not an executable on PATH and not an alias' }));
    const res = await create(app, { provider: 'claude_code', label: 'x', command: 'nope' });
    expect(res.statusCode).toBe(422);
    expect(res.json().fields[0]).toEqual({ field: 'command', message: 'nope is not an executable on PATH and not an alias' });
  });
  it('accepts a resolvable command, and never checks the fake provider or an empty command', async () => {
    const seen: string[] = [];
    const app = await withResolver(async (n) => { seen.push(n); return { ok: true }; });
    expect((await create(app, { provider: 'claude_code', label: 'a', command: 'claude-work' })).statusCode).toBe(201);
    expect((await create(app, { provider: 'fake', label: 'b', command: 'whatever' })).statusCode).toBe(201);
    expect((await create(app, { provider: 'claude_code', label: 'c' })).statusCode).toBe(201);
    expect(seen).toEqual(['claude-work']);
  });
});

describe('POST /v1/accounts', () => {
  it('creates a connected account, makes its config dir, writes account.changed, answers 201 with Location', async () => {
    const { deps, app } = await setup();
    const res = await create(app, { provider: 'claude_code', label: 'work', max_sessions_per_5h: 40 });
    expect(res.statusCode).toBe(201);
    expect(res.headers.location).toBe('/v1/accounts/a_012345');
    expect(res.json()).toEqual({
      id: 'a_012345', provider: 'claude_code', label: 'work', config_dir: '/home/.orch/accounts/a_012345/claude', command: null, state: 'connected',
      max_sessions_per_5h: 40, limit_until: null, five_hour_utilization: null, five_hour_resets_at: null, seven_day_utilization: null,
      seven_day_resets_at: null, rate_status: null, rate_updated_at: null, created_at: '2026-12-13T09:15:30.000Z',
    });
    expect(deps.test.mkdirs).toEqual(['/home/.orch/accounts/a_012345/claude']);
    expect(deps.db.state.accounts.length).toBe(1);
    expect(deps.db.state.events).toEqual([{ id: 1, run_id: null, task_id: null, session_id: null, ts: NOW, kind: 'account.changed', payload: { account_id: 'a_012345', change: 'created' } }]);
  });
  it('max_sessions_per_5h defaults to config accounts.default_max_sessions_per_5h (null)', async () => {
    const { app } = await setup();
    expect((await create(app, { provider: 'fake', label: 'f' })).json().max_sessions_per_5h).toBeNull();
  });
  it('creates Antigravity and Codex accounts, each with its own login folder name', async () => {
    const { deps, app } = await setup();
    const a = (await create(app, { provider: 'antigravity', label: 'g' })).json();
    const c = (await create(app, { provider: 'codex', label: 'c', command: 'codex-work' })).json();
    expect(a.provider).toBe('antigravity');
    expect(a.config_dir).toMatch(/\/antigravity$/);
    expect(c.provider).toBe('codex');
    expect(c.config_dir).toMatch(/\/codex$/);
    expect(c.command).toBe('codex-work');
    expect(deps.test.mkdirs.length).toBe(2);
  });
  it('stores an optional custom command, as a name or an absolute path', async () => {
    const { deps, app } = await setup();
    expect((await create(app, { provider: 'claude_code', label: 'personal', command: 'claude-work' })).json().command).toBe('claude-work');
    expect((await create(app, { provider: 'claude_code', label: 'p2', command: '/Users/me/.local/bin/claude-work' })).json().command).toBe('/Users/me/.local/bin/claude-work');
    expect(deps.db.state.accounts[0]!.command).toBe('claude-work');
  });
  it('422 for a command with spaces, quotes or shell syntax', async () => {
    const { app } = await setup();
    for (const command of ['claude --dangerous', 'claude; rm -rf /', '$(evil)', '"claude"', '', 'a b']) {
      expect((await create(app, { provider: 'claude_code', label: 'x', command })).statusCode).toBe(422);
    }
  });
  it('409 conflict_state when the label is already used; nothing is created', async () => {
    const { deps, app } = await setup([makeAccount({ label: 'work' })]);
    const res = await create(app, { provider: 'claude_code', label: 'work' });
    expect(res.statusCode).toBe(409);
    expect(res.json().code).toBe('conflict_state');
    expect(deps.test.mkdirs).toEqual([]);
    expect(deps.db.state.accounts.length).toBe(1);
  });
  it('422 validation_failed for a bad provider, empty or long label, cap 0, or unknown key', async () => {
    const { app } = await setup();
    for (const p of [{ provider: 'gpt', label: 'x' }, { provider: 'fake', label: '' }, { provider: 'fake', label: 'x'.repeat(65) }, { provider: 'fake', label: 'x', max_sessions_per_5h: 0 }, { provider: 'fake', label: 'x', extra: 1 }, { label: 'x' }]) {
      expect((await create(app, p)).statusCode).toBe(422);
    }
  });
});

describe('GET /v1/accounts/:id/models', () => {
  const withEngine = async (result: unknown) => {
    const { createFakeEngine } = await import('../helpers/fake-engine');
    const engine = createFakeEngine();
    engine.results.listAccountModels = result;
    const deps = makeDeps({ db: createFakeDb({ accounts: [makeAccount({ id: 'a_aaaaaa' })] }), engine } as never);
    return makeRouteApp(deps, registerAccountRoutes);
  };
  it('returns the models the CLI listed', async () => {
    const app = await withEngine({ ok: true, source: 'cli', models: [{ id: 'm1', label: 'Model 1' }] });
    expect((await app.inject({ url: '/v1/accounts/a_aaaaaa/models' })).json()).toEqual({ source: 'cli', models: [{ id: 'm1', label: 'Model 1' }], message: null });
  });
  it('is 200 with source unavailable and the reason when the CLI cannot say', async () => {
    const app = await withEngine({ ok: false, code: 'not_logged_in', message: 'sign in first' });
    expect((await app.inject({ url: '/v1/accounts/a_aaaaaa/models' })).json()).toEqual({ source: 'unavailable', models: [], message: 'sign in first' });
  });
  it('404 for an unknown account', async () => {
    const app = await withEngine({ ok: true, source: 'cli', models: [] });
    expect((await app.inject({ url: '/v1/accounts/a_zzzzzz/models' })).statusCode).toBe(404);
  });
});
