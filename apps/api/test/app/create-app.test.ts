import { describe, it, expect } from 'vitest';
import { createApp } from '../../src/app/create-app';
import { makeDeps, HOST, TOKEN } from '../helpers/make-deps';
import { createFakeDb } from '../helpers/fake-db';
import { makeAccount, makeProfile, makeRun } from '../helpers/rows';

const auth = { host: HOST, 'x-orch-token': TOKEN };
const build = async (over: Record<string, unknown> = {}) => {
  const deps = makeDeps({ db: createFakeDb({ runs: [makeRun()], accounts: [makeAccount()], profiles: [makeProfile({ roles: ['planner', 'builder'] }), makeProfile({ id: 'pf_bbbbbb', label: 'qa', roles: ['qa'] })] }), ...over });
  return { deps, app: await createApp(deps) };
};

describe('createApp: security order', () => {
  it('403 for a wrong Host before anything else; 401 without a token; health needs no token', async () => {
    const { app } = await build();
    expect((await app.inject({ url: '/v1/health', headers: { host: 'evil.example:8787' } })).statusCode).toBe(403);
    expect((await app.inject({ url: '/v1/runs', headers: { host: HOST } })).statusCode).toBe(401);
    const health = await app.inject({ url: '/v1/health', headers: { host: HOST } });
    expect(health.statusCode).toBe(200);
    expect(health.json().status).toBe('ok');
  });
  it('403 for a wrong Origin even with a valid token', async () => {
    const { app } = await build();
    const res = await app.inject({ url: '/v1/runs', headers: { ...auth, origin: 'http://evil.example' } });
    expect(res.statusCode).toBe(403);
    expect(res.json().code).toBe('forbidden_origin');
  });
  it('the launch URL sets the cookie; the cookie then authenticates API calls', async () => {
    const { app } = await build();
    const launch = await app.inject({ url: '/?t=' + TOKEN, headers: { host: HOST } });
    expect(launch.statusCode).toBe(302);
    expect(launch.headers['set-cookie']).toContain('orch_token=' + TOKEN);
    const res = await app.inject({ url: '/v1/runs', headers: { host: HOST, cookie: 'orch_token=' + TOKEN } });
    expect(res.statusCode).toBe(200);
  });
});

describe('createApp: common behaviour', () => {
  it('every /v1 response has X-Request-Id (a UUID), no-store and nosniff; no CORS headers', async () => {
    const { app } = await build();
    const res = await app.inject({ url: '/v1/runs/r-4kx9m2', headers: auth });
    expect(res.statusCode).toBe(200);
    expect(res.headers['x-request-id']).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(Object.keys(res.headers).some((h) => h.startsWith('access-control-'))).toBe(false);
  });
  it('errors carry the same request id in the body and the header', async () => {
    const { app } = await build();
    const res = await app.inject({ url: '/v1/runs/r-zzzzzz', headers: auth });
    expect(res.statusCode).toBe(404);
    expect(res.json().request_id).toBe(res.headers['x-request-id']);
  });
  it('unknown /v1 path is 404 not_found; OPTIONS is 404 not_found', async () => {
    const { app } = await build();
    expect((await app.inject({ url: '/v1/nope', headers: auth })).json().code).toBe('not_found');
    const opt = await app.inject({ method: 'OPTIONS', url: '/v1/runs', headers: auth });
    expect(opt.statusCode).toBe(404);
    expect(opt.json().code).toBe('not_found');
  });
  it('unparseable JSON is 422 validation_failed and a body over 1 MiB is 413 payload_too_large', async () => {
    const { app } = await build();
    const bad = await app.inject({ method: 'PUT', url: '/v1/settings', headers: { ...auth, 'content-type': 'application/json' }, payload: '{oops' });
    expect(bad.statusCode).toBe(422);
    const big = await app.inject({ method: 'PUT', url: '/v1/settings', headers: { ...auth, 'content-type': 'application/json' }, payload: JSON.stringify({ git_user_name: 'x'.repeat(1048577) }) });
    expect(big.statusCode).toBe(413);
    expect(big.json().code).toBe('payload_too_large');
  });
  it('POST /v1/runs works end to end through the full stack', async () => {
    const { app } = await build();
    const res = await app.inject({ method: 'POST', url: '/v1/runs', headers: { ...auth, 'idempotency-key': 'key-0123456789abcdef' }, payload: { repo: 'acme/web', goal: 'g' } });
    expect(res.statusCode).toBe(201);
    expect(res.headers.location).toBe('/v1/runs/r-012345');
  });
  it('close() shuts down without error', async () => {
    const { app } = await build();
    await expect(app.close()).resolves.toBeUndefined();
  });
});
