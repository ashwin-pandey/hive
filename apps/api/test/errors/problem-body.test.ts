import { describe, it, expect } from 'vitest';
import { buildProblem } from '../../src/errors/problem-body';

describe('buildProblem', () => {
  it('builds a 404 body from the catalogue', () => {
    expect(buildProblem('not_found', 'No such run.', 'req-1')).toEqual({
      status: 404,
      body: {
        type: 'https://orch.local/errors/not_found', title: 'Not found', status: 404, code: 'not_found',
        detail: 'No such run.', retryable: false, request_id: 'req-1',
      },
    });
  });
  it('copies extras into the body after the standard keys', () => {
    const r = buildProblem('precondition_failed', 'Stale plan.', 'req-2', { current_etag: '"abc"' });
    expect(r.status).toBe(412);
    expect(r.body.current_etag).toBe('"abc"');
    expect(Object.keys(r.body)).toEqual(['type', 'title', 'status', 'code', 'detail', 'retryable', 'request_id', 'current_etag']);
  });
  it('uses retryable true for cap_reached with retry_after_s', () => {
    const r = buildProblem('cap_reached', 'Too many runs.', 'req-3', { retry_after_s: 30 });
    expect(r.status).toBe(429);
    expect(r.body.retryable).toBe(true);
    expect(r.body.retry_after_s).toBe(30);
  });
  it('validation_failed carries fields', () => {
    const fields = [{ field: 'goal', message: 'Required' }];
    expect(buildProblem('validation_failed', 'Bad body.', 'r', { fields }).body.fields).toEqual(fields);
  });
});
