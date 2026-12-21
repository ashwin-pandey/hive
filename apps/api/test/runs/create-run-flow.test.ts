import { describe, it, expect } from 'vitest';
import { createRunFlow } from '../../src/runs/create-run-flow';
import { makeDeps } from '../helpers/make-deps';
import { createFakeDb } from '../helpers/fake-db';
import { makeAccount, makeProfile, makeRun, NOW } from '../helpers/rows';
import { ApiError } from '../../src/errors/api-error';

const KEY = 'key-0123456789abcdef';
const profiles = [
  makeProfile({ id: 'pf_aaaaaa', roles: ['planner', 'builder'] }),
  makeProfile({ id: 'pf_bbbbbb', label: 'qa', roles: ['qa'] }),
];
const seed = (extra: Record<string, unknown> = {}) => createFakeDb({ accounts: [makeAccount()], profiles, ...extra });
const input = (over: Record<string, unknown> = {}, hash = 'h1') => ({ body: { repo: 'acme/web', goal: 'Add a page' } as any, key: KEY, hash, ...over });
const fail = async (p: Promise<unknown>): Promise<ApiError> => { try { await p; } catch (e) { return e as ApiError; } throw new Error('expected failure'); };

describe('createRunFlow: success', () => {
  it('creates a planning run, a run.created event and an idempotency record in one transaction, then kicks the engine', async () => {
    const deps = makeDeps({ db: seed() });
    const r = await createRunFlow(deps, input());
    expect(r.status).toBe(201);
    expect(r.replay).toBe(false);
    expect(r.runId).toBe('r-012345');
    const body = JSON.parse(r.bodyText);
    expect(body).toMatchObject({
      id: 'r-012345', repo: 'acme/web', base_branch: 'main', run_branch: 'orch/r-012345/run', goal: 'Add a page', project_kind: 'existing',
      state: 'planning', pause_reason: null, ticket: null, preset: 'strict', session_budget: null, fast_test: null, fix_rounds: 0,
      pr_url: null, created_at: '2026-12-13T09:15:30.000Z', updated_at: '2026-12-13T09:15:30.000Z', approved_at: null, finished_at: null, sessions_used: 0,
    });
    expect(body.task_counts).toEqual({ blocked: 0, ready: 0, building: 0, checking: 0, qa: 0, merging: 0, merged: 0, needs_you: 0, skipped: 0, cancelled: 0 });
    expect('guidance' in body).toBe(false);
    const s = deps.db.state;
    expect(deps.db.txCount).toBe(1);
    expect(s.runs[0]).toMatchObject({ id: 'r-012345', state: 'planning', guidance: null, created_at: NOW });
    expect(s.events).toEqual([{ id: 1, run_id: 'r-012345', task_id: null, session_id: null, ts: NOW, kind: 'run.created', payload: { repo: 'acme/web', base_branch: 'main', goal: 'Add a page', ticket: null, preset: 'strict' } }]);
    expect(s.idempotency).toEqual([{ key: KEY, request_hash: 'h1', run_id: 'r-012345', response_status: 201, response_body: r.bodyText, created_at: NOW }]);
    expect(deps.engine.calls.map((c: any) => c.method)).toEqual(['githubStatus', 'checkRepoAccess', 'kick']);
  });
  it('uses the preset from the body, and strict when none is given', async () => {
    const std = await createRunFlow(makeDeps({ db: seed() }), input({ body: { repo: 'acme/web', goal: 'g', preset: 'standard' } }));
    expect(JSON.parse(std.bodyText).preset).toBe('standard');
    const def = await createRunFlow(makeDeps({ db: seed() }), input());
    expect(JSON.parse(def.bodyText).preset).toBe('strict');
  });
  it('uses the default preset saved in Settings when the body gives none', async () => {
    const permissions = { get: () => ({ groups: [], custom: [], default_preset: 'standard' }) } as never;
    const r = await createRunFlow(makeDeps({ db: seed(), permissions } as never), input());
    expect(JSON.parse(r.bodyText).preset).toBe('standard');
    const explicit = await createRunFlow(makeDeps({ db: seed(), permissions } as never), input({ body: { repo: 'acme/web', goal: 'g', preset: 'strict' } }));
    expect(JSON.parse(explicit.bodyText).preset).toBe('strict');
  });
  it('uses base_branch and ticket from the body', async () => {
    const deps = makeDeps({ db: seed() });
    const r = await createRunFlow(deps, input({ body: { repo: 'solarsquare/itt-api', goal: 'g', base_branch: 'develop', ticket: 'ITT-1' } }));
    expect(JSON.parse(r.bodyText)).toMatchObject({ base_branch: 'develop', ticket: 'ITT-1' });
  });
});

describe('createRunFlow: idempotency', () => {
  it('replays the stored response (same key, same hash) without creating anything', async () => {
    const deps = makeDeps({ db: seed() });
    const first = await createRunFlow(deps, input());
    const again = await createRunFlow(deps, input());
    expect(again).toEqual({ status: 201, bodyText: first.bodyText, replay: true, runId: 'r-012345' });
    expect(deps.db.state.runs.length).toBe(1);
    expect(deps.db.state.events.length).toBe(1);
  });
  it('422 idempotency_mismatch for the same key and a different hash', async () => {
    const deps = makeDeps({ db: seed() });
    await createRunFlow(deps, input());
    expect((await fail(createRunFlow(deps, input({}, 'other')))).code).toBe('idempotency_mismatch');
  });
  it('treats a record older than 24 h as absent, replaces it, and creates a new run', async () => {
    const old = { key: KEY, request_hash: 'h1', run_id: 'r-aaaaaa', response_status: 201, response_body: '{}', created_at: NOW - 25 * 3600000 };
    const deps = makeDeps({ db: seed({ idempotency: [old] }) });
    const r = await createRunFlow(deps, input());
    expect(r.replay).toBe(false);
    expect(deps.db.state.idempotency.map((x: any) => x.run_id)).toEqual(['r-012345']);
  });
});

describe('createRunFlow: failures store nothing', () => {
  it('503 gh_not_authenticated with retry_after_s', async () => {
    const deps = makeDeps({ db: seed() });
    deps.engine.results.githubStatus = { ok: false, message: 'not logged in' };
    const e = await fail(createRunFlow(deps, input()));
    expect(e.code).toBe('gh_not_authenticated');
    expect(e.extras).toEqual({ retry_after_s: 10 });
    expect(deps.db.state.idempotency).toEqual([]);
  });
  it('422 validation_failed on the repo field, with the reason, when the repository cannot be read; nothing is stored', async () => {
    const deps = makeDeps({ db: seed() });
    const message = 'GitHub says the repository was not found.';
    deps.engine.results.checkRepoAccess = { ok: false, kind: 'repo_not_found', message };
    const e = await fail(createRunFlow(deps, input()));
    expect(e.code).toBe('validation_failed');
    expect(e.message).toBe(message);
    expect(e.extras).toEqual({ fields: [{ field: 'repo', message }] });
    expect(deps.db.state.runs).toEqual(seed().state.runs);
    expect(deps.db.state.idempotency).toEqual([]);
  });
  it('429 cap_reached when 5 runs are active (default cap), but not with 4', async () => {
    const runs = (n: number) => Array.from({ length: n }, (_, i) => makeRun({ id: `r-aaaaa${i}`, state: i === 0 ? 'paused' : 'running' }));
    const e = await fail(createRunFlow(makeDeps({ db: seed({ runs: runs(5) }) }), input()));
    expect(e.code).toBe('cap_reached');
    expect(e.extras).toEqual({ retry_after_s: 30 });
    expect((await createRunFlow(makeDeps({ db: seed({ runs: runs(4) }) }), input())).status).toBe(201);
    const done = [...runs(4), makeRun({ id: 'r-dddddd', state: 'done' }), makeRun({ id: 'r-eeeeee', state: 'cancelled' })];
    expect((await createRunFlow(makeDeps({ db: seed({ runs: done }) }), input())).status).toBe(201);
  });
  it('422 ticket_required for owner solarsquare without a ticket; other owners need none', async () => {
    const deps = makeDeps({ db: seed() });
    const e = await fail(createRunFlow(deps, input({ body: { repo: 'solarsquare/itt-api', goal: 'g' } })));
    expect(e.code).toBe('ticket_required');
    expect((e.extras.fields as any[])[0].field).toBe('ticket');
    expect((await createRunFlow(deps, input({ body: { repo: 'acme/web', goal: 'g' } }))).status).toBe(201);
  });
  it('a stored repo policy overrides the owner default in both directions', async () => {
    const need = { repo: 'acme/web', require_ticket: true, test_argv: null, updated_at: NOW };
    expect((await fail(createRunFlow(makeDeps({ db: seed({ repoPolicies: [need] }) }), input()))).code).toBe('ticket_required');
    const free = { repo: 'solarsquare/itt-api', require_ticket: false, test_argv: null, updated_at: NOW };
    const r = await createRunFlow(makeDeps({ db: seed({ repoPolicies: [free] }) }), input({ body: { repo: 'solarsquare/itt-api', goal: 'g' } }));
    expect(r.status).toBe(201);
  });
  it('422 profile_missing_role when roles are not covered', async () => {
    const deps = makeDeps({ db: createFakeDb({ accounts: [makeAccount()], profiles: [profiles[0]] }) });
    expect((await fail(createRunFlow(deps, input()))).code).toBe('profile_missing_role');
  });
  it('checks in order: idempotency, gh, cap, ticket, roles (gh failure wins over missing roles)', async () => {
    const deps = makeDeps({ db: createFakeDb() });
    deps.engine.results.githubStatus = { ok: false, message: 'x' };
    expect((await fail(createRunFlow(deps, input()))).code).toBe('gh_not_authenticated');
  });
});
