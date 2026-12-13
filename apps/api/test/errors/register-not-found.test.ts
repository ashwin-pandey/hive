import { describe, it, expect } from 'vitest';
import Fastify from 'fastify';
import { registerNotFound } from '../../src/errors/register-not-found';

describe('registerNotFound', () => {
  const build = () => {
    const app = Fastify({ genReqId: () => 'req-9' });
    app.get('/v1/health', async () => ({ ok: true }));
    registerNotFound(app);
    return app;
  };
  it('answers an unknown path with 404 not_found problem+json', async () => {
    const res = await build().inject({ method: 'GET', url: '/v1/nope?x=1' });
    expect(res.statusCode).toBe(404);
    expect(res.headers['content-type']).toBe('application/problem+json; charset=utf-8');
    expect(res.json()).toMatchObject({ code: 'not_found', status: 404, request_id: 'req-9', retryable: false });
  });
  it('answers OPTIONS with 404 not_found (no CORS support)', async () => {
    const res = await build().inject({ method: 'OPTIONS', url: '/v1/health' });
    expect(res.statusCode).toBe(404);
    expect(res.json().code).toBe('not_found');
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });
  it('leaves real routes alone', async () => {
    const res = await build().inject({ method: 'GET', url: '/v1/health' });
    expect(res.statusCode).toBe(200);
  });
});
