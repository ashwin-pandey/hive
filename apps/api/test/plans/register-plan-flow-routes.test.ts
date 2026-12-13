import { describe, it, expect } from 'vitest';
import { registerPlanFlowRoutes } from '../../src/plans/register-plan-flow-routes';
import { makeDeps } from '../helpers/make-deps';
import { createFakeDb } from '../helpers/fake-db';
import { makeRouteApp } from '../helpers/route-app';
import { makeAccount, makePlan, makeProfile, makeRun } from '../helpers/rows';
import { planEtag } from '../../src/util/hashing';

const ETAG = planEtag(makePlan().body);
const profiles = [makeProfile({ id: 'pf_aaaaaa', roles: ['planner', 'builder'] }), makeProfile({ id: 'pf_bbbbbb', label: 'qa', roles: ['qa'] })];
async function setup(over: Record<string, unknown> = {}, runState = 'awaiting_approval') {
  const db = createFakeDb({ runs: [makeRun({ state: runState })], plans: [makePlan(over)], accounts: [makeAccount()], profiles });
  const deps = makeDeps({ db });
  return { db, deps, app: await makeRouteApp(deps, registerPlanFlowRoutes) };
}
const approve = (app: any, etag: string | null = ETAG) => app.inject({ method: 'POST', url: '/v1/runs/r-4kx9m2/plan/approve', headers: etag === null ? {} : { 'if-match': etag } });
const revise = (app: any, body: unknown) => app.inject({ method: 'POST', url: '/v1/runs/r-4kx9m2/plan/revise', payload: body });

describe('POST /v1/runs/:runId/plan/approve', () => {
  it('calls engine.approvePlan(runId, latest plan id) and returns the fresh run', async () => {
    const { db, deps, app } = await setup();
    deps.engine.results.approvePlan = () => { db.state.runs[0].state = 'running'; return { ok: true }; };
    const res = await approve(app);
    expect(res.statusCode).toBe(200);
    expect(res.json().state).toBe('running');
    expect(deps.engine.calls).toEqual([{ method: 'approvePlan', args: ['r-4kx9m2', 'r-4kx9m2.v1'] }]);
  });
  it('422 validation_failed without If-Match; 412 with a stale one (current_etag given)', async () => {
    const { deps, app } = await setup();
    const none = await approve(app, null);
    expect(none.statusCode).toBe(422);
    expect(none.json().fields[0].field).toBe('If-Match');
    const stale = await approve(app, '"stale"');
    expect(stale.statusCode).toBe(412);
    expect(stale.json().current_etag).toBe(ETAG);
    expect(deps.engine.calls).toEqual([]);
  });
  it('409 run_not_approvable when the run is not awaiting_approval or the plan is already approved', async () => {
    const running = await setup({}, 'running');
    const r1 = await approve(running.app);
    expect(r1.statusCode).toBe(409);
    expect(r1.json()).toMatchObject({ code: 'run_not_approvable', current_state: 'running' });
    const approved = await setup({ approved_at: 123 });
    expect((await approve(approved.app)).json().code).toBe('run_not_approvable');
  });
  it('422 profile_missing_role when roles are not covered, without calling the engine', async () => {
    const db = createFakeDb({ runs: [makeRun({ state: 'awaiting_approval' })], plans: [makePlan()], accounts: [makeAccount()], profiles: [profiles[0]] });
    const deps = makeDeps({ db });
    const res = await approve(await makeRouteApp(deps, registerPlanFlowRoutes));
    expect(res.statusCode).toBe(422);
    expect(res.json().code).toBe('profile_missing_role');
    expect(deps.engine.calls).toEqual([]);
  });
  it('maps an engine plan_invalid to 422 plan_invalid with fields', async () => {
    const { deps, app } = await setup();
    deps.engine.results.approvePlan = { ok: false, code: 'plan_invalid', message: 'Plan is not valid.', errors: ['fast_test unresolved'] };
    const res = await approve(app);
    expect(res.statusCode).toBe(422);
    expect(res.json()).toMatchObject({ code: 'plan_invalid', fields: [{ field: 'body', message: 'fast_test unresolved' }] });
  });
  it('404 for an unknown run', async () => {
    const { app } = await setup();
    const res = await app.inject({ method: 'POST', url: '/v1/runs/r-zzzzzz/plan/approve', headers: { 'if-match': ETAG } });
    expect(res.statusCode).toBe(404);
  });
});

describe('POST /v1/runs/:runId/plan/revise', () => {
  it('calls engine.rejectPlan(runId, instruction) and answers 202 with the run', async () => {
    const { db, deps, app } = await setup();
    deps.engine.results.rejectPlan = () => { db.state.runs[0].state = 'planning'; return { ok: true }; };
    const res = await revise(app, { instruction: 'Split task 2' });
    expect(res.statusCode).toBe(202);
    expect(res.json().state).toBe('planning');
    expect(deps.engine.calls).toEqual([{ method: 'rejectPlan', args: ['r-4kx9m2', 'Split task 2'] }]);
  });
  it('409 conflict_state when the run is not awaiting_approval', async () => {
    const { deps, app } = await setup({}, 'running');
    const res = await revise(app, { instruction: 'x' });
    expect(res.statusCode).toBe(409);
    expect(res.json()).toMatchObject({ code: 'conflict_state', current_state: 'running' });
    expect(deps.engine.calls).toEqual([]);
  });
  it('422 validation_failed for a missing, empty, over-long or extra instruction', async () => {
    const { app } = await setup();
    for (const body of [{}, { instruction: '' }, { instruction: 'x'.repeat(4001) }, { instruction: 'ok', more: 1 }]) {
      expect((await revise(app, body)).statusCode).toBe(422);
    }
  });
});
