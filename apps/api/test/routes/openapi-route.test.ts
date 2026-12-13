import { describe, it, expect, afterEach } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { readFileSync } from 'node:fs';
import { makeDeps } from '../helpers/make-deps';
import { makeRouteApp } from '../helpers/route-app';
import { registerOpenApiRoute } from '../../src/routes/register-openapi-route';

const dirs: string[] = [];
afterEach(() => { for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true }); });
const tmp = (name: string, text: string): string => { const d = mkdtempSync(join(tmpdir(), 'openapi-')); dirs.push(d); writeFileSync(join(d, name), text); return join(d, name); };
const reg = (openapiPath: string) => (app: any) => registerOpenApiRoute(app, { openapiPath });

describe('registerOpenApiRoute: GET /v1/openapi.yaml', () => {
  it('serves the file text unchanged as application/yaml', async () => {
    const text = 'openapi: 3.1.0\ninfo:\n  title: t\n';
    const app = await makeRouteApp(makeDeps(), reg(tmp('openapi.yaml', text)));
    const res = await app.inject({ method: 'GET', url: '/v1/openapi.yaml' });
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toBe('application/yaml; charset=utf-8');
    expect(res.body).toBe(text);
  });
  it('serves the packaged contract file (JSON is valid YAML 1.2) byte for byte', async () => {
    const packaged = resolve(process.cwd(), '../../packages/contract/openapi.json');
    const app = await makeRouteApp(makeDeps(), reg(packaged));
    const res = await app.inject({ method: 'GET', url: '/v1/openapi.yaml' });
    expect(res.statusCode).toBe(200);
    expect(res.body).toBe(readFileSync(packaged, 'utf8'));
    expect(res.body).toContain('"operationId"');
  });
  it('a missing file is 404 not_found as problem+json', async () => {
    const app = await makeRouteApp(makeDeps(), reg('/nonexistent/openapi.yaml'));
    const res = await app.inject({ method: 'GET', url: '/v1/openapi.yaml' });
    expect(res.statusCode).toBe(404);
    expect(res.headers['content-type']).toContain('application/problem+json');
    expect(JSON.parse(res.body).code).toBe('not_found');
  });
  it('only GET is routed: POST is 404 or 405', async () => {
    const app = await makeRouteApp(makeDeps(), reg(tmp('o.yaml', 'x')));
    const res = await app.inject({ method: 'POST', url: '/v1/openapi.yaml', payload: {} });
    expect([404, 405]).toContain(res.statusCode);
  });
});
