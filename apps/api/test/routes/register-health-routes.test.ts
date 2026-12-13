import { describe, it, expect } from 'vitest';
import { registerHealthRoutes } from '../../src/routes/register-health-routes';
import { makeDeps } from '../helpers/make-deps';
import { makeRouteApp } from '../helpers/route-app';

describe('GET /v1/health', () => {
  it('returns status, version, uptime in whole seconds and schema version', async () => {
    const deps = makeDeps();
    deps.test.clockState.mono = 1000 + 61500;
    const res = await (await makeRouteApp(deps, registerHealthRoutes)).inject({ url: '/v1/health' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: 'ok', version: '1.0.0', uptime_s: 61, schema_version: 1 });
  });
});

describe('GET /v1/github/status', () => {
  it('reports the engine result with an ISO checked_at (the fixture shape)', async () => {
    const deps = makeDeps();
    deps.engine.results.githubStatus = { ok: true, message: 'github.com: Logged in\n' };
    const res = await (await makeRouteApp(deps, registerHealthRoutes)).inject({ url: '/v1/github/status' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ ok: true, message: 'github.com: Logged in', checked_at: '2026-12-13T09:15:30.000Z' });
  });
  it('is still 200 when gh is not authenticated, and cuts the message to 500 characters', async () => {
    const deps = makeDeps();
    deps.engine.results.githubStatus = { ok: false, message: 'x'.repeat(900) };
    const res = await (await makeRouteApp(deps, registerHealthRoutes)).inject({ url: '/v1/github/status' });
    expect(res.statusCode).toBe(200);
    expect(res.json().ok).toBe(false);
    expect(res.json().message.length).toBe(500);
  });
});
