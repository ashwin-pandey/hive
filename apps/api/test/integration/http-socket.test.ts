import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { makeRealServices, type RealServices } from '../helpers/real-services';

let r: RealServices;
let web: string;
beforeEach(async () => {
  web = mkdtempSync(join(tmpdir(), 'orch-web-'));
  mkdirSync(join(web, 'assets'));
  writeFileSync(join(web, 'index.html'), '<!doctype html><title>console</title>');
  writeFileSync(join(web, 'assets/app.js'), 'console.log(1)');
  r = await makeRealServices({ webRoot: web });
});
afterEach(async () => { await r.close(); rmSync(web, { recursive: true, force: true }); });

const base = (): string => `http://127.0.0.1:${r.port}`;

describe('REST stack over a real socket (auth-spec)', () => {
  it('GET /v1/health is open; every /v1 response carries X-Request-Id, no-store and nosniff, and no CORS header', async () => {
    const res = await fetch(base() + '/v1/health');
    expect(res.status).toBe(200);
    expect(res.headers.get('x-request-id')).toMatch(/^[0-9a-f-]{36}$/);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect([...res.headers.keys()].some((k) => k.startsWith('access-control-'))).toBe(false);
  });

  it('other /v1 routes need the token: header or cookie works, nothing is 401 problem+json, a wrong token is 401', async () => {
    const none = await fetch(base() + '/v1/runs');
    expect(none.status).toBe(401);
    expect(none.headers.get('content-type')).toContain('application/problem+json');
    expect((await fetch(base() + '/v1/runs', { headers: { 'X-Orch-Token': 'x'.repeat(43) } })).status).toBe(401);
    expect((await r.get('/v1/runs')).status).toBe(200);
    expect((await fetch(base() + '/v1/runs', { headers: { Cookie: `orch_token=${r.token}` } })).status).toBe(200);
  });

  it('OPTIONS is 404 and a foreign Origin is 403 forbidden_origin', async () => {
    expect((await fetch(base() + '/v1/runs', { method: 'OPTIONS', headers: { 'X-Orch-Token': r.token } })).status).toBe(404);
    const o = await r.get('/v1/runs', { Origin: 'http://evil.example' });
    expect(o.status).toBe(403);
    expect((await o.json()).code).toBe('forbidden_origin');
  });

  it('GET /v1/openapi.yaml serves the contract text behind the token', async () => {
    const res = await r.get('/v1/openapi.yaml');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('application/yaml; charset=utf-8');
    const text = await res.text();
    expect(text).toContain('operationId');
    expect(JSON.parse(text).openapi).toMatch(/^3\./);
    expect((await fetch(base() + '/v1/openapi.yaml')).status).toBe(401);
  });

  it('a body over 1 MiB is 413 payload_too_large and invalid JSON is 422', async () => {
    const big = await fetch(base() + '/v1/runs', { method: 'POST', headers: { 'X-Orch-Token': r.token, 'Content-Type': 'application/json', 'Idempotency-Key': 'k'.repeat(20) }, body: JSON.stringify({ goal: 'x'.repeat(1048577) }) });
    expect(big.status).toBe(413);
    const bad = await fetch(base() + '/v1/runs', { method: 'POST', headers: { 'X-Orch-Token': r.token, 'Content-Type': 'application/json', 'Idempotency-Key': 'k'.repeat(20) }, body: '{oops' });
    expect(bad.status).toBe(422);
  });
});

describe('console files over a real socket (auth-spec section 2)', () => {
  it('GET /?t=<token> is 302 with the session cookie; the cookie then opens / and /assets/app.js', async () => {
    const launch = await fetch(`${base()}/?t=${r.token}`, { redirect: 'manual' });
    expect(launch.status).toBe(302);
    expect(launch.headers.get('location')).toBe('/');
    const cookie = `orch_token=${r.token}`;
    expect(launch.headers.get('set-cookie')).toBe(`${cookie}; HttpOnly; SameSite=Strict; Path=/`);
    const index = await fetch(base() + '/', { headers: { Cookie: cookie } });
    expect(index.status).toBe(200);
    expect(await index.text()).toContain('<title>console</title>');
    const js = await fetch(base() + '/assets/app.js', { headers: { Cookie: cookie } });
    expect(js.status).toBe(200);
    expect(await js.text()).toBe('console.log(1)');
  });

  it('without a credential: / and /assets/app.js are 401, and an HTML Accept gets the "Launch link needed" page', async () => {
    expect((await fetch(base() + '/assets/app.js')).status).toBe(401);
    const page = await fetch(base() + '/', { headers: { Accept: 'text/html' } });
    expect(page.status).toBe(401);
    expect(await page.text()).toContain('Launch link needed');
    expect((await fetch(`${base()}/?t=wrong`, { redirect: 'manual' })).status).toBe(401);
  });
});
