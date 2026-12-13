import { describe, it, expect } from 'vitest';
import Fastify from 'fastify';
import { rejectUnauthorized } from '../../src/auth/reject-unauthorized';
import { createErrorHandler } from '../../src/errors/error-handler';

const log = { debug() {}, info() {}, warn() {}, error() {} };
function build() {
  const app = Fastify({ genReqId: () => 'req-u' });
  app.setErrorHandler(createErrorHandler(log));
  app.get('/runs', async (req, reply) => rejectUnauthorized(req, reply));
  app.get('/v1/x', async (req, reply) => rejectUnauthorized(req, reply));
  return app;
}

describe('rejectUnauthorized', () => {
  it('sends the static HTML page with status 401 for a browser on a console path', async () => {
    const res = await build().inject({ url: '/runs', headers: { accept: 'text/html' } });
    expect(res.statusCode).toBe(401);
    expect(res.headers['content-type']).toBe('text/html; charset=utf-8');
    expect(res.body).toContain('<h1>Launch link needed</h1>');
    expect(res.body).toContain('Open the launch URL printed by the orchestrator service in your terminal.');
  });
  it('throws unauthorized (problem+json 401) when Accept is not html', async () => {
    const res = await build().inject({ url: '/runs', headers: { accept: 'application/json' } });
    expect(res.statusCode).toBe(401);
    expect(res.json().code).toBe('unauthorized');
  });
  it('throws unauthorized for an /v1 path even for a browser', async () => {
    const res = await build().inject({ url: '/v1/x', headers: { accept: 'text/html' } });
    expect(res.statusCode).toBe(401);
    expect(res.headers['content-type']).toBe('application/problem+json; charset=utf-8');
  });
});
