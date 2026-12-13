import { describe, it, expect } from 'vitest';
import Fastify from 'fastify';
import { registerCommonHeaders } from '../../src/http/register-common-headers';

function build() {
  const app = Fastify({ genReqId: () => 'req-77' });
  registerCommonHeaders(app);
  app.get('/v1/things', async () => ({ ok: true }));
  app.get('/v1/cached', async (_req, reply) => { reply.header('Cache-Control', 'no-cache, no-transform'); return { ok: true }; });
  app.get('/runs', async () => 'page');
  return app;
}

describe('registerCommonHeaders', () => {
  it('adds X-Request-Id to every response', async () => {
    const app = build();
    expect((await app.inject({ url: '/v1/things' })).headers['x-request-id']).toBe('req-77');
    expect((await app.inject({ url: '/runs' })).headers['x-request-id']).toBe('req-77');
    expect((await app.inject({ url: '/v1/missing' })).headers['x-request-id']).toBe('req-77');
  });
  it('adds Cache-Control no-store and nosniff to /v1 responses, including 404s', async () => {
    const app = build();
    for (const url of ['/v1/things', '/v1/missing']) {
      const res = await app.inject({ url });
      expect(res.headers['cache-control']).toBe('no-store');
      expect(res.headers['x-content-type-options']).toBe('nosniff');
    }
  });
  it('keeps a Cache-Control header that the route already set', async () => {
    const res = await build().inject({ url: '/v1/cached' });
    expect(res.headers['cache-control']).toBe('no-cache, no-transform');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });
  it('does not add the /v1 headers to console paths', async () => {
    const res = await build().inject({ url: '/runs' });
    expect(res.headers['cache-control']).toBeUndefined();
    expect(res.headers['x-content-type-options']).toBeUndefined();
  });
});
