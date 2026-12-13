import { describe, it, expect } from 'vitest';
import { registerPlanWriteRoute } from '../../src/plans/register-plan-write-route';
import { makeDeps } from '../helpers/make-deps';
import { createFakeDb } from '../helpers/fake-db';
import { makeRouteApp } from '../helpers/route-app';
import { makePlan, makePlanBody, makeRun, NOW } from '../helpers/rows';
import { planEtag } from '../../src/util/hashing';

const v1 = makePlan();
async function setup(state = 'awaiting_approval') {
  const db = createFakeDb({ runs: [makeRun({ state })], plans: [makePlan()] });
  const deps = makeDeps({ db });
  return { db, app: await makeRouteApp(deps, registerPlanWriteRoute) };
}
const put = (app: any, body: unknown, etag: string | null = planEtag(v1.body)) =>
  app.inject({ method: 'PUT', url: '/v1/runs/r-4kx9m2/plan', headers: etag === null ? {} : { 'if-match': etag }, payload: body });

describe('PUT /v1/runs/:runId/plan', () => {
  it('saves an edited body as version 2, writes plan.saved, and returns the new detail and ETag', async () => {
    const { db, app } = await setup();
    const body = makePlanBody();
    body.tasks[1].title = 'Second, renamed';
    const res = await put(app, { body });
    expect(res.statusCode).toBe(200);
    const detail = res.json();
    expect(detail.plan).toMatchObject({ id: 'r-4kx9m2.v2', version: 2, created_at: '2026-12-13T09:15:30.000Z', approved_at: null });
    expect(detail.plan.body.tasks[1].title).toBe('Second, renamed');
    expect(detail.etag).toBe(planEtag(body));
    expect(res.headers.etag).toBe(detail.etag);
    expect(detail.versions.map((v: any) => v.version)).toEqual([1, 2]);
    expect(db.state.plans.length).toBe(2);
    expect(db.state.events).toEqual([{ id: 1, run_id: 'r-4kx9m2', task_id: null, session_id: null, ts: NOW, kind: 'plan.saved', payload: { plan_id: 'r-4kx9m2.v2', version: 2, task_count: 2 } }]);
  });
  it('an identical body (same hash, key order ignored) answers 200 with the unchanged plan, no new version and no event', async () => {
    const { db, app } = await setup();
    const reordered = JSON.parse(JSON.stringify(makePlanBody()));
    const res = await put(app, { body: { tasks: reordered.tasks.map((t: any) => Object.fromEntries(Object.entries(t).reverse())) } });
    expect(res.statusCode).toBe(200);
    expect(res.json().plan.version).toBe(1);
    expect(res.headers.etag).toBe(planEtag(v1.body));
    expect(db.state.plans.length).toBe(1);
    expect(db.state.events).toEqual([]);
  });
  it('422 validation_failed when If-Match is missing (field If-Match)', async () => {
    const { app } = await setup();
    const res = await put(app, { body: makePlanBody() }, null);
    expect(res.statusCode).toBe(422);
    expect(res.json().fields[0].field).toBe('If-Match');
  });
  it('412 precondition_failed with current_etag when If-Match is stale', async () => {
    const { db, app } = await setup();
    const res = await put(app, { body: makePlanBody() }, '"stale"');
    expect(res.statusCode).toBe(412);
    expect(res.json()).toMatchObject({ code: 'precondition_failed', current_etag: planEtag(v1.body) });
    expect(db.state.plans.length).toBe(1);
  });
  it('409 conflict_state when the run is not awaiting_approval', async () => {
    const { app } = await setup('running');
    const res = await put(app, { body: makePlanBody() });
    expect(res.statusCode).toBe(409);
    expect(res.json()).toMatchObject({ code: 'conflict_state', current_state: 'running' });
  });
  it('422 plan_invalid with fields for a schema error and for a dependency cycle', async () => {
    const { db, app } = await setup();
    const bad = makePlanBody();
    bad.tasks[0].contract.checks = [];
    const r1 = await put(app, { body: bad });
    expect(r1.statusCode).toBe(422);
    expect(r1.json().code).toBe('plan_invalid');
    expect(r1.json().fields.some((f: any) => f.field === 'tasks.0.contract.checks')).toBe(true);
    const cyc = makePlanBody();
    cyc.tasks[0].deps = [2];
    const r2 = await put(app, { body: cyc });
    expect(r2.json()).toMatchObject({ code: 'plan_invalid', fields: [{ field: 'tasks', message: 'dep_cycle: tasks 1,2 depend on each other' }] });
    expect(db.state.plans.length).toBe(1);
  });
  it('422 validation_failed for a request without body or with extra keys; 404 for an unknown run', async () => {
    const { app } = await setup();
    expect((await put(app, {})).statusCode).toBe(422);
    expect((await put(app, { body: makePlanBody(), extra: 1 })).statusCode).toBe(422);
    const res = await app.inject({ method: 'PUT', url: '/v1/runs/r-zzzzzz/plan', headers: { 'if-match': '"x"' }, payload: { body: makePlanBody() } });
    expect(res.statusCode).toBe(404);
  });
});
