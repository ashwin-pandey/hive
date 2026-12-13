import { describe, it, expect } from 'vitest';
import Fastify from 'fastify';
import { createErrorHandler } from '../../src/errors/error-handler';
import { ApiError } from '../../src/errors/api-error';

function build(bodyLimit = 1048576) {
  const lines: Array<{ msg: string; fields?: unknown }> = [];
  const log = { debug() {}, info() {}, warn() {}, error: (msg: string, fields?: unknown) => { lines.push({ msg, fields }); } };
  const app = Fastify({ genReqId: () => 'req-1', bodyLimit });
  app.setErrorHandler(createErrorHandler(log));
  app.get('/api-error', async () => { throw new ApiError('conflict_state', 'Run is done.', { current_state: 'done' }); });
  app.get('/retry', async () => { throw new ApiError('cap_reached', 'Too many runs.', { retry_after_s: 30 }); });
  app.get('/boom', async () => { throw new Error('secret stack detail at /Users/x/file.ts:1'); });
  app.post('/echo', async (req) => ({ got: req.body }));
  return { app, lines };
}

describe('createErrorHandler', () => {
  it('maps ApiError to its problem+json response with request_id and extras', async () => {
    const { app } = build();
    const res = await app.inject({ method: 'GET', url: '/api-error' });
    expect(res.statusCode).toBe(409);
    expect(res.headers['content-type']).toBe('application/problem+json; charset=utf-8');
    expect(res.json()).toEqual({
      type: 'https://orch.local/errors/conflict_state', title: 'Conflict with current state', status: 409, code: 'conflict_state',
      detail: 'Run is done.', retryable: false, request_id: 'req-1', current_state: 'done',
    });
  });
  it('sets Retry-After when extras has retry_after_s', async () => {
    const { app } = build();
    const res = await app.inject({ method: 'GET', url: '/retry' });
    expect(res.statusCode).toBe(429);
    expect(res.headers['retry-after']).toBe('30');
    expect(res.json().retry_after_s).toBe(30);
  });
  it('maps an unknown error to internal_error without leaking its message, and logs it', async () => {
    const { app, lines } = build();
    const res = await app.inject({ method: 'GET', url: '/boom' });
    expect(res.statusCode).toBe(500);
    const body = res.json();
    expect(body.code).toBe('internal_error');
    expect(body.retryable).toBe(true);
    expect(JSON.stringify(body)).not.toContain('secret stack');
    expect(lines.length).toBe(1);
    expect(lines[0]!.fields).toMatchObject({ request_id: 'req-1' });
  });
  it('maps a too-large body (statusCode 413) to payload_too_large', async () => {
    const { app } = build(10);
    const res = await app.inject({ method: 'POST', url: '/echo', payload: { text: 'x'.repeat(100) } });
    expect(res.statusCode).toBe(413);
    expect(res.json().code).toBe('payload_too_large');
  });
  it('maps unparseable JSON to 422 validation_failed with field body', async () => {
    const { app } = build();
    const res = await app.inject({ method: 'POST', url: '/echo', headers: { 'content-type': 'application/json' }, payload: '{bad' });
    expect(res.statusCode).toBe(422);
    const body = res.json();
    expect(body.code).toBe('validation_failed');
    expect(body.fields[0].field).toBe('body');
  });
  it('maps a wrong content type to 422 validation_failed', async () => {
    const { app } = build();
    const res = await app.inject({ method: 'POST', url: '/echo', headers: { 'content-type': 'application/xml' }, payload: '<a/>' });
    expect(res.statusCode).toBe(422);
    expect(res.json().code).toBe('validation_failed');
  });
});
