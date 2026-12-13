import { describe, it, expect, beforeAll } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { registerConsoleRoutes } from '../../src/routes/register-console-routes';
import { makeDeps, TOKEN } from '../helpers/make-deps';
import { makeRouteApp } from '../helpers/route-app';

let webRoot = '';
beforeAll(() => {
  webRoot = mkdtempSync(join(tmpdir(), 'orch-web-'));
  mkdirSync(join(webRoot, 'assets'));
  writeFileSync(join(webRoot, 'index.html'), '<html><body>console</body></html>');
  writeFileSync(join(webRoot, 'assets', 'app.js'), 'console.log(1);');
});

describe('registerConsoleRoutes: launch (GET /)', () => {
  it('a valid t answers 302 to / with the orch_token cookie and no-store', async () => {
    const app = await makeRouteApp(makeDeps({ webRoot }), registerConsoleRoutes);
    const res = await app.inject({ url: '/?t=' + TOKEN });
    expect(res.statusCode).toBe(302);
    expect(res.headers.location).toBe('/');
    expect(res.headers['set-cookie']).toBe(`orch_token=${TOKEN}; HttpOnly; SameSite=Strict; Path=/`);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body).toBe('');
  });
  it('a wrong t answers 401 and sets no cookie (problem+json for non-browsers, HTML for browsers)', async () => {
    const app = await makeRouteApp(makeDeps({ webRoot }), registerConsoleRoutes);
    const api = await app.inject({ url: '/?t=wrong' });
    expect(api.statusCode).toBe(401);
    expect(api.json().code).toBe('unauthorized');
    expect(api.headers['set-cookie']).toBeUndefined();
    const html = await app.inject({ url: '/?t=wrong', headers: { accept: 'text/html' } });
    expect(html.statusCode).toBe(401);
    expect(html.body).toContain('<h1>Launch link needed</h1>');
  });
  it('without t it serves index.html (the auth guard has already checked the cookie)', async () => {
    const app = await makeRouteApp(makeDeps({ webRoot }), registerConsoleRoutes);
    const res = await app.inject({ url: '/' });
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toBe('text/html; charset=utf-8');
    expect(res.body).toBe('<html><body>console</body></html>');
  });
});

describe('registerConsoleRoutes: console pages and assets', () => {
  it('serves index.html for every console path', async () => {
    const app = await makeRouteApp(makeDeps({ webRoot }), registerConsoleRoutes);
    for (const url of ['/runs', '/runs/r-4kx9m2', '/runs/r-4kx9m2/plan', '/settings/accounts']) {
      const res = await app.inject({ url });
      expect(res.statusCode).toBe(200);
      expect(res.body).toContain('console');
    }
  });
  it('serves files under /assets/', async () => {
    const app = await makeRouteApp(makeDeps({ webRoot }), registerConsoleRoutes);
    const res = await app.inject({ url: '/assets/app.js' });
    expect(res.statusCode).toBe(200);
    expect(res.body).toBe('console.log(1);');
  });
  it('answers 404 not_found for the console pages when webRoot is null, but still redirects a valid launch', async () => {
    const app = await makeRouteApp(makeDeps({ webRoot: null }), registerConsoleRoutes);
    const page = await app.inject({ url: '/runs' });
    expect(page.statusCode).toBe(404);
    expect(page.json().code).toBe('not_found');
    expect((await app.inject({ url: '/?t=' + TOKEN })).statusCode).toBe(302);
  });
});
