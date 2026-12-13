import { describe, it, expect } from 'vitest';
import { registerPlanReadRoute } from '../../src/plans/register-plan-read-route';
import { makeDeps } from '../helpers/make-deps';
import { createFakeDb } from '../helpers/fake-db';
import { makeRouteApp } from '../helpers/route-app';
import { makePlan, makeRun } from '../helpers/rows';
import { planEtag } from '../../src/util/hashing';

const v1 = makePlan();
const v2 = makePlan({ id: 'r-4kx9m2.v2', version: 2, body: { tasks: [makePlan().body.tasks[0]] } });
const app = async (plans = [v1, v2]) => makeRouteApp(makeDeps({ db: createFakeDb({ runs: [makeRun({ state: 'awaiting_approval' })], plans }) }), registerPlanReadRoute);

describe('GET /v1/runs/:runId/plan', () => {
  it('returns the latest plan with the versions list and an ETag header equal to the etag field', async () => {
    const res = await (await app()).inject({ url: '/v1/runs/r-4kx9m2/plan' });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.plan.id).toBe('r-4kx9m2.v2');
    expect(body.versions.map((v: any) => v.version)).toEqual([1, 2]);
    expect(body.etag).toBe(planEtag(v2.body));
    expect(res.headers.etag).toBe(body.etag);
  });
  it('returns the requested version', async () => {
    const res = await (await app()).inject({ url: '/v1/runs/r-4kx9m2/plan?version=1' });
    expect(res.json().plan.id).toBe('r-4kx9m2.v1');
    expect(res.headers.etag).toBe(planEtag(v1.body));
  });
  it('404 not_found for an unknown version, an unknown run, or a run without a plan', async () => {
    const a = await app();
    expect((await a.inject({ url: '/v1/runs/r-4kx9m2/plan?version=9' })).json().code).toBe('not_found');
    expect((await a.inject({ url: '/v1/runs/r-zzzzzz/plan' })).json().code).toBe('not_found');
    expect((await (await app([])).inject({ url: '/v1/runs/r-4kx9m2/plan' })).json().code).toBe('not_found');
  });
  it('422 validation_failed for a bad version', async () => {
    const a = await app();
    for (const v of ['0', 'abc', '-1', '1.5']) {
      const res = await a.inject({ url: '/v1/runs/r-4kx9m2/plan?version=' + v });
      expect(res.statusCode).toBe(422);
      expect(res.json().fields[0].field).toBe('version');
    }
  });
});
