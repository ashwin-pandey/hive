import { describe, expect, it } from 'vitest';
import { createRequester } from '../../src/api/request';
import { isApiError } from '../../src/api/api-error';
import { makeFakeFetch, problem } from '../helpers/fake-fetch';
import type { Fixture } from '../helpers/fixtures';

const empty: Fixture = { name: 't', description: '', responses: [] };

describe('createRequester', () => {
  it('prefixes /v1, sends same-origin credentials and Accept', async () => {
    const seen: Array<RequestInit | undefined> = [];
    const f = async (_u: string, init?: RequestInit) => {
      seen.push(init);
      return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    };
    const req = createRequester(f);
    const out = await req<{ ok: boolean }>('GET', '/health');
    expect(out).toEqual({ ok: true });
    expect(seen[0]?.method).toBe('GET');
    expect(seen[0]?.credentials).toBe('same-origin');
    expect((seen[0]?.headers as Record<string, string>).Accept).toBe('application/json');
    expect(seen[0]?.body).toBeUndefined();
  });
  it('builds the query in key order and drops undefined values', async () => {
    const fake = makeFakeFetch(empty, { 'GET /v1/runs?limit=50&offset=0&state=paused': { status: 200, body: { items: [] } } });
    const req = createRequester(fake.fetch);
    await req('GET', '/runs', { query: { limit: 50, offset: 0, state: 'paused', extra: undefined } });
    expect(fake.calls[0]?.url).toBe('/v1/runs?limit=50&offset=0&state=paused');
  });
  it('sends a JSON body with Content-Type and merges custom headers', async () => {
    const fake = makeFakeFetch(empty, { 'POST /v1/runs': { status: 201, body: { id: 'r-4kx9m2' } } });
    const req = createRequester(fake.fetch);
    const out = await req<{ id: string }>('POST', '/runs', { body: { goal: 'x' }, headers: { 'Idempotency-Key': 'k1' } });
    expect(out.id).toBe('r-4kx9m2');
    expect(fake.calls[0]?.body).toEqual({ goal: 'x' });
    expect(fake.calls[0]?.headers['Content-Type']).toBe('application/json');
    expect(fake.calls[0]?.headers['Idempotency-Key']).toBe('k1');
  });
  it('returns undefined for 204', async () => {
    const fake = makeFakeFetch(empty, { 'DELETE /v1/accounts/a_4kx9m2': { status: 204 } });
    const req = createRequester(fake.fetch);
    expect(await req('DELETE', '/accounts/a_4kx9m2')).toBeUndefined();
  });
  it('throws ApiError built from a problem+json answer', async () => {
    const fake = makeFakeFetch(empty, { 'POST /v1/runs/r-4kx9m2/pause': problem(409, 'conflict_state', 'Run is not running', { current_state: 'paused' }) });
    const req = createRequester(fake.fetch);
    const err = await req('POST', '/runs/r-4kx9m2/pause').catch((e: unknown) => e);
    expect(isApiError(err)).toBe(true);
    if (isApiError(err)) {
      expect(err.status).toBe(409);
      expect(err.code).toBe('conflict_state');
      expect(err.problem.current_state).toBe('paused');
      expect(err.message).toBe('Run is not running');
    }
  });
  it('synthesizes an http_error when the error body is not a problem', async () => {
    const f = async () => new Response('<html>bad gateway</html>', { status: 502, statusText: 'Bad Gateway', headers: { 'Content-Type': 'text/html' } });
    const err = await createRequester(f)('GET', '/runs').catch((e: unknown) => e);
    expect(isApiError(err)).toBe(true);
    if (isApiError(err)) {
      expect(err.code).toBe('http_error');
      expect(err.status).toBe(502);
      expect(err.problem.retryable).toBe(true);
      expect(err.message).toBe('Request failed with status 502.');
    }
  });
  it('maps a thrown fetch to network_error with status 0', async () => {
    const f = async () => { throw new TypeError('Failed to fetch'); };
    const err = await createRequester(f)('GET', '/runs').catch((e: unknown) => e);
    expect(isApiError(err)).toBe(true);
    if (isApiError(err)) {
      expect(err.code).toBe('network_error');
      expect(err.status).toBe(0);
      expect(err.problem.retryable).toBe(true);
      expect(err.message).toBe('Could not reach the server.');
    }
  });
});
