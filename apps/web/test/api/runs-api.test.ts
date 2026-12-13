import { describe, expect, it } from 'vitest';
import { createRunsApi } from '../../src/api/runs-api';
import { createRequester } from '../../src/api/request';
import { isApiError } from '../../src/api/api-error';
import { makeFakeFetch, problem } from '../helpers/fake-fetch';
import { fixtureBody } from '../helpers/fixtures';

const run = fixtureBody('running', 'getRun');

function setup(extra: Parameters<typeof makeFakeFetch>[1] = {}) {
  const fake = makeFakeFetch('running', extra);
  return { fake, api: createRunsApi(createRequester(fake.fetch)) };
}

describe('createRunsApi', () => {
  it('listRuns uses limit, offset and the optional state filter', async () => {
    const { fake, api } = setup();
    const page = await api.listRuns({ limit: 50, offset: 0 });
    expect(page.total).toBe(1);
    expect(fake.calls[0]?.url).toBe('/v1/runs?limit=50&offset=0');
    await api.listRuns({ limit: 50, offset: 50, state: 'paused' }).catch(() => undefined);
    expect(fake.calls[1]?.url).toBe('/v1/runs?limit=50&offset=50&state=paused');
  });
  it('getRun returns the fixture run', async () => {
    const { api } = setup();
    expect((await api.getRun('r-4kx9m2')).id).toBe('r-4kx9m2');
  });
  it('createRun posts the body with the Idempotency-Key header', async () => {
    const { fake, api } = setup({ 'POST /v1/runs': { status: 201, body: run } });
    const out = await api.createRun({ repo: 'solarsquare/itt-api', goal: 'g' }, 'key-1');
    expect(out.id).toBe('r-4kx9m2');
    expect(fake.calls[0]?.method).toBe('POST');
    expect(fake.calls[0]?.headers['Idempotency-Key']).toBe('key-1');
    expect(fake.calls[0]?.body).toEqual({ repo: 'solarsquare/itt-api', goal: 'g' });
  });
  it('pause, resume and cancel post to the action sub-paths without a body', async () => {
    const { fake, api } = setup({
      'POST /v1/runs/r-4kx9m2/pause': { status: 200, body: run },
      'POST /v1/runs/r-4kx9m2/resume': { status: 200, body: run },
      'POST /v1/runs/r-4kx9m2/cancel': { status: 200, body: run },
    });
    await api.pauseRun('r-4kx9m2');
    await api.resumeRun('r-4kx9m2');
    await api.cancelRun('r-4kx9m2');
    expect(fake.calls.map((c) => c.url)).toEqual(['/v1/runs/r-4kx9m2/pause', '/v1/runs/r-4kx9m2/resume', '/v1/runs/r-4kx9m2/cancel']);
    expect(fake.calls.every((c) => c.body === undefined)).toBe(true);
  });
  it('a 409 becomes an ApiError with the current state', async () => {
    const { api } = setup({ 'POST /v1/runs/r-4kx9m2/pause': problem(409, 'conflict_state', 'not running', { current_state: 'paused' }) });
    const err = await api.pauseRun('r-4kx9m2').catch((e: unknown) => e);
    expect(isApiError(err) && err.problem.current_state).toBe('paused');
  });
});

describe('plan calls', () => {
  const planDetail = {
    plan: { id: 'r-4kx9m2.v1', run_id: 'r-4kx9m2', version: 1, body: { tasks: [] }, created_at: '2026-12-13T09:00:00.000Z', approved_at: null },
    versions: [], etag: '"abc"',
  };
  it('getPlan adds ?version only when given', async () => {
    const { fake, api } = setup({
      'GET /v1/runs/r-4kx9m2/plan': { status: 200, body: planDetail },
      'GET /v1/runs/r-4kx9m2/plan?version=1': { status: 200, body: planDetail },
    });
    await api.getPlan('r-4kx9m2');
    await api.getPlan('r-4kx9m2', 1);
    expect(fake.calls.map((c) => c.url)).toEqual(['/v1/runs/r-4kx9m2/plan', '/v1/runs/r-4kx9m2/plan?version=1']);
  });
  it('putPlan sends If-Match and wraps the body', async () => {
    const { fake, api } = setup({ 'PUT /v1/runs/r-4kx9m2/plan': { status: 200, body: planDetail } });
    await api.putPlan('r-4kx9m2', { tasks: [] }, '"abc"');
    expect(fake.calls[0]?.headers['If-Match']).toBe('"abc"');
    expect(fake.calls[0]?.body).toEqual({ body: { tasks: [] } });
  });
  it('a 412 on putPlan carries the current etag', async () => {
    const { api } = setup({ 'PUT /v1/runs/r-4kx9m2/plan': problem(412, 'precondition_failed', 'stale', { current_etag: '"new"' }) });
    const err = await api.putPlan('r-4kx9m2', { tasks: [] }, '"old"').catch((e: unknown) => e);
    expect(isApiError(err) && err.problem.current_etag).toBe('"new"');
  });
  it('revisePlan posts the instruction', async () => {
    const { fake, api } = setup({ 'POST /v1/runs/r-4kx9m2/plan/revise': { status: 202, body: run } });
    await api.revisePlan('r-4kx9m2', 'Split task 2');
    expect(fake.calls[0]?.body).toEqual({ instruction: 'Split task 2' });
  });
  it('approvePlan sends If-Match and no body', async () => {
    const { fake, api } = setup({ 'POST /v1/runs/r-4kx9m2/plan/approve': { status: 200, body: run } });
    await api.approvePlan('r-4kx9m2', '"abc"');
    expect(fake.calls[0]?.headers['If-Match']).toBe('"abc"');
    expect(fake.calls[0]?.body).toBeUndefined();
  });
});
