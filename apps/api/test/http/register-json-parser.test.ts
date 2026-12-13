import { describe, it, expect } from 'vitest';
import Fastify from 'fastify';
import { registerJsonParser } from '../../src/http/register-json-parser';
import { createErrorHandler } from '../../src/errors/error-handler';

const log = { debug() {}, info() {}, warn() {}, error() {} };
function build(bodyLimit = 1048576) {
  const app = Fastify({ genReqId: () => 'req-1', bodyLimit });
  app.setErrorHandler(createErrorHandler(log));
  registerJsonParser(app);
  app.post('/echo', async (req) => ({ got: req.body ?? null }));
  return app;
}

describe('registerJsonParser', () => {
  it('parses a JSON body', async () => {
    const res = await build().inject({ method: 'POST', url: '/echo', payload: { a: 1 } });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ got: { a: 1 } });
  });
  it('rejects unparseable JSON with 422 validation_failed and field body', async () => {
    const res = await build().inject({ method: 'POST', url: '/echo', headers: { 'content-type': 'application/json' }, payload: '{"a":' });
    expect(res.statusCode).toBe(422);
    expect(res.json().code).toBe('validation_failed');
    expect(res.json().fields[0].field).toBe('body');
  });
  it('treats an empty JSON body as no body', async () => {
    const res = await build().inject({ method: 'POST', url: '/echo', headers: { 'content-type': 'application/json' }, payload: '' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ got: null });
  });
  it('rejects text/plain and other content types with 422 validation_failed', async () => {
    for (const ct of ['text/plain', 'application/xml']) {
      const res = await build().inject({ method: 'POST', url: '/echo', headers: { 'content-type': ct }, payload: 'hello' });
      expect(res.statusCode).toBe(422);
      expect(res.json().code).toBe('validation_failed');
    }
  });
  it('rejects a body over the limit with 413 payload_too_large', async () => {
    const res = await build(10).inject({ method: 'POST', url: '/echo', payload: { text: 'x'.repeat(100) } });
    expect(res.statusCode).toBe(413);
    expect(res.json().code).toBe('payload_too_large');
  });
});
