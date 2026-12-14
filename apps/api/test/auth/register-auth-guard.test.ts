import { describe, it, expect } from 'vitest';
import Fastify from 'fastify';
import { registerAuthGuard } from '../../src/auth/register-auth-guard';
import { createErrorHandler } from '../../src/errors/error-handler';
import { HOST, PORT, TOKEN } from '../helpers/make-deps';

const log = { debug() {}, info() {}, warn() {}, error() {} };
async function build() {
  const app = Fastify({ genReqId: () => 'req-g' });
  app.setErrorHandler(createErrorHandler(log));
  registerAuthGuard(app, { token: TOKEN, getPort: () => PORT });
  app.get('/v1/health', async () => ({ status: 'ok' }));
  app.get('/v1/secret', async () => ({ secret: true }));
  app.post('/v1/secret', async () => ({ posted: true }));
  app.get('/runs', async () => 'console');
  app.get('/', async () => 'launch');
  await app.ready();
  return app;
}
const base = { host: HOST };
const code = (res: { json(): { code: string } }) => res.json().code;

describe('registerAuthGuard: Host and Origin (checked first, on every route)', () => {
  it('403 forbidden_origin for a wrong or missing Host, even on /v1/health and /', async () => {
    const app = await build();
    for (const url of ['/v1/health', '/', '/v1/secret']) {
      const res = await app.inject({ url, headers: { host: 'evil.example:8787', 'x-orch-token': TOKEN } });
      expect(res.statusCode).toBe(403);
      expect(code(res)).toBe('forbidden_origin');
    }
    expect((await app.inject({ url: '/v1/health', headers: { host: '127.0.0.1' } })).statusCode).toBe(403);
  });
  it('403 forbidden_origin for a wrong Origin; allows the exact origin and no origin', async () => {
    const app = await build();
    const bad = await app.inject({ url: '/v1/secret', headers: { ...base, 'x-orch-token': TOKEN, origin: 'http://127.0.0.1:9999' } });
    expect(bad.statusCode).toBe(403);
    expect(code(bad)).toBe('forbidden_origin');
    const good = await app.inject({ url: '/v1/secret', headers: { ...base, 'x-orch-token': TOKEN, origin: 'http://127.0.0.1:8787' } });
    expect(good.statusCode).toBe(200);
  });
  it('checks Host before the token (wrong Host and no token is 403, not 401)', async () => {
    const res = await (await build()).inject({ url: '/v1/secret', headers: { host: 'evil.example:8787' } });
    expect(res.statusCode).toBe(403);
  });
});

describe('registerAuthGuard: token', () => {
  it('401 unauthorized without a credential on an API route', async () => {
    const res = await (await build()).inject({ url: '/v1/secret', headers: base });
    expect(res.statusCode).toBe(401);
    expect(code(res)).toBe('unauthorized');
    expect(res.headers['www-authenticate']).toBeUndefined();
  });
  it('401 for a wrong cookie or wrong header', async () => {
    const app = await build();
    expect((await app.inject({ url: '/v1/secret', headers: { ...base, cookie: 'orch_token=wrong' } })).statusCode).toBe(401);
    expect((await app.inject({ url: '/v1/secret', headers: { ...base, 'x-orch-token': 'wrong' } })).statusCode).toBe(401);
  });
  it('accepts the cookie, the X-Orch-Token header, and either one when the other is wrong', async () => {
    const app = await build();
    expect((await app.inject({ url: '/v1/secret', headers: { ...base, cookie: 'orch_token=' + TOKEN } })).statusCode).toBe(200);
    expect((await app.inject({ url: '/v1/secret', headers: { ...base, 'x-orch-token': TOKEN } })).statusCode).toBe(200);
    expect((await app.inject({ url: '/v1/secret', headers: { ...base, cookie: 'orch_token=wrong', 'x-orch-token': TOKEN } })).statusCode).toBe(200);
    expect((await app.inject({ method: 'POST', url: '/v1/secret', headers: { ...base, cookie: 'orch_token=' + TOKEN } })).statusCode).toBe(200);
  });
  it('GET /v1/health needs no credential; GET / needs none only when the t parameter is present', async () => {
    const app = await build();
    expect((await app.inject({ url: '/v1/health', headers: base })).statusCode).toBe(200);
    expect((await app.inject({ url: '/?t=whatever', headers: base })).statusCode).toBe(200);
    expect((await app.inject({ url: '/', headers: base })).statusCode).toBe(401);
    expect((await app.inject({ url: '/', headers: { ...base, cookie: 'orch_token=' + TOKEN } })).statusCode).toBe(200);
  });
  it('POST /v1/health is not exempt', async () => {
    const app = await build();
    expect((await app.inject({ method: 'POST', url: '/v1/health', headers: base })).statusCode).toBe(401);
  });
});

describe('registerAuthGuard: 401 for browser pages', () => {
  it('answers a console path with a static HTML page when Accept contains text/html', async () => {
    const res = await (await build()).inject({ url: '/runs', headers: { ...base, accept: 'text/html,application/xhtml+xml' } });
    expect(res.statusCode).toBe(401);
    expect(res.headers['content-type']).toBe('text/html; charset=utf-8');
    expect(res.body).toContain('<h1>Launch link needed</h1>');
    expect(res.body).toContain('Open the launch URL printed by the orchestrator service in your terminal.');
  });
  it('answers a console path with problem+json when Accept is not html', async () => {
    const res = await (await build()).inject({ url: '/runs', headers: { ...base, accept: 'application/json' } });
    expect(res.statusCode).toBe(401);
    expect(code(res)).toBe('unauthorized');
  });
  it('answers an /v1 path with problem+json even when Accept contains text/html', async () => {
    const res = await (await build()).inject({ url: '/v1/secret', headers: { ...base, accept: 'text/html' } });
    expect(res.statusCode).toBe(401);
    expect(res.headers['content-type']).toBe('application/problem+json; charset=utf-8');
  });
  it('lets an authenticated console request through', async () => {
    const res = await (await build()).inject({ url: '/runs', headers: { ...base, cookie: 'orch_token=' + TOKEN } });
    expect(res.statusCode).toBe(200);
  });
});

describe('registerAuthGuard: token not required (ORCH_NO_TOKEN=1)', () => {
  async function buildOpen() {
    const app = Fastify({ genReqId: () => 'req-o' });
    app.setErrorHandler(createErrorHandler(log));
    registerAuthGuard(app, { token: TOKEN, getPort: () => PORT, tokenRequired: false });
    app.get('/v1/secret', async () => ({ secret: true }));
    app.post('/v1/secret', async () => ({ posted: true }));
    await app.ready();
    return app;
  }
  it('lets a request without a token through', async () => {
    const app = await buildOpen();
    expect((await app.inject({ url: '/v1/secret', headers: { host: HOST } })).statusCode).toBe(200);
  });
  it('still rejects a wrong Host or a foreign Origin (DNS rebinding and cross-site posts)', async () => {
    const app = await buildOpen();
    const bad = await app.inject({ url: '/v1/secret', headers: { host: 'evil.example:8787' } });
    expect(bad.statusCode).toBe(403);
    const cross = await app.inject({ method: 'POST', url: '/v1/secret', headers: { host: HOST, origin: 'https://evil.example' }, payload: {} });
    expect(cross.statusCode).toBe(403);
  });
});
