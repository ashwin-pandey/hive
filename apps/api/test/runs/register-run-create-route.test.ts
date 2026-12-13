import { describe, it, expect } from 'vitest';
import { registerRunCreateRoute } from '../../src/runs/register-run-create-route';
import { makeDeps } from '../helpers/make-deps';
import { createFakeDb } from '../helpers/fake-db';
import { makeAccount, makeProfile } from '../helpers/rows';
import { makeRouteApp } from '../helpers/route-app';

const KEY = 'key-0123456789abcdef';
const setup = async () => {
  const db = createFakeDb({ accounts: [makeAccount()], profiles: [makeProfile({ roles: ['planner', 'builder'] }), makeProfile({ id: 'pf_bbbbbb', label: 'qa', roles: ['qa'] })] });
  const deps = makeDeps({ db });
  return { deps, app: await makeRouteApp(deps, registerRunCreateRoute) };
};
/** key: the header value, or null to send no Idempotency-Key header. */
const post = (app: any, body: unknown, key: string | null = KEY) =>
  app.inject({ method: 'POST', url: '/v1/runs', headers: key === null ? {} : { 'idempotency-key': key }, payload: body });

describe('POST /v1/runs', () => {
  it('201 with the run view, Location, and a stored idempotency record', async () => {
    const { deps, app } = await setup();
    const res = await post(app, { repo: 'acme/web', goal: 'Add a page' });
    expect(res.statusCode).toBe(201);
    expect(res.headers.location).toBe('/v1/runs/r-012345');
    expect(res.headers['content-type']).toBe('application/json; charset=utf-8');
    expect(res.headers['idempotent-replay']).toBeUndefined();
    expect(res.json()).toMatchObject({ id: 'r-012345', state: 'planning', base_branch: 'main', repo: 'acme/web' });
    expect(deps.db.state.idempotency.length).toBe(1);
  });
  it('replays the identical bytes with Idempotent-Replay: true and creates no second run', async () => {
    const { deps, app } = await setup();
    const first = await post(app, { repo: 'acme/web', goal: 'Add a page' });
    const second = await post(app, { goal: 'Add a page', repo: 'acme/web' });
    expect(second.statusCode).toBe(201);
    expect(second.body).toBe(first.body);
    expect(second.headers['idempotent-replay']).toBe('true');
    expect(second.headers.location).toBe('/v1/runs/r-012345');
    expect(deps.db.state.runs.length).toBe(1);
  });
  it('422 idempotency_mismatch for the same key with a different body', async () => {
    const { app } = await setup();
    await post(app, { repo: 'acme/web', goal: 'one' });
    const res = await post(app, { repo: 'acme/web', goal: 'two' });
    expect(res.statusCode).toBe(422);
    expect(res.json().code).toBe('idempotency_mismatch');
  });
  it('422 validation_failed for a missing or malformed Idempotency-Key (field Idempotency-Key)', async () => {
    const { app } = await setup();
    for (const key of [null, 'short', 'has spaces in it 123456', 'x'.repeat(65)]) {
      const res = await post(app, { repo: 'acme/web', goal: 'g' }, key);
      expect(res.statusCode).toBe(422);
      expect(res.json().fields[0].field).toBe('Idempotency-Key');
    }
  });
  it('422 validation_failed for a bad body: bad repo, empty goal, unknown property, over-long ticket', async () => {
    const { app } = await setup();
    for (const body of [{ repo: 'no-slash', goal: 'g' }, { repo: 'a/b', goal: '' }, { repo: 'a/b', goal: 'g', extra: 1 }, { repo: 'a/b', goal: 'g', ticket: 'T'.repeat(65) }, {}]) {
      const res = await post(app, body);
      expect(res.statusCode).toBe(422);
      expect(res.json().code).toBe('validation_failed');
    }
  });
  it('maps flow failures: 503 gh_not_authenticated carries Retry-After', async () => {
    const { deps, app } = await setup();
    deps.engine.results.githubStatus = { ok: false, message: 'no' };
    const res = await post(app, { repo: 'acme/web', goal: 'g' });
    expect(res.statusCode).toBe(503);
    expect(res.headers['retry-after']).toBe('10');
  });
  it('accepts a null ticket and a base_branch', async () => {
    const { app } = await setup();
    const res = await post(app, { repo: 'acme/web', goal: 'g', ticket: null, base_branch: 'develop' });
    expect(res.statusCode).toBe(201);
    expect(res.json().base_branch).toBe('develop');
  });
});
