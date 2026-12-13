import { describe, it, expect } from 'vitest';
import { registerTaskControlRoutes } from '../../src/routes/register-task-control-routes';
import { makeDeps } from '../helpers/make-deps';
import { createFakeDb } from '../helpers/fake-db';
import { makeRouteApp } from '../helpers/route-app';
import { makeRun, makeTask } from '../helpers/rows';

async function setup(state = 'needs_you') {
  const db = createFakeDb({ runs: [makeRun()], tasks: [makeTask({ state })] });
  const deps = makeDeps({ db });
  return { db, deps, app: await makeRouteApp(deps, registerTaskControlRoutes) };
}

describe('POST /v1/tasks/:taskId/retry', () => {
  it('calls engine.retryTask(taskId, null) with no body and returns the fresh task', async () => {
    const { db, deps, app } = await setup();
    deps.engine.results.retryTask = () => { db.state.tasks[0].state = 'ready'; return { ok: true }; };
    const res = await app.inject({ method: 'POST', url: '/v1/tasks/r-4kx9m2.t1/retry' });
    expect(res.statusCode).toBe(200);
    expect(res.json().state).toBe('ready');
    expect(deps.engine.calls).toEqual([{ method: 'retryTask', args: ['r-4kx9m2.t1', null] }]);
  });
  it('passes the guidance text', async () => {
    const { deps, app } = await setup();
    await app.inject({ method: 'POST', url: '/v1/tasks/r-4kx9m2.t1/retry', payload: { guidance: 'Use the existing helper' } });
    expect(deps.engine.calls[0]!.args).toEqual(['r-4kx9m2.t1', 'Use the existing helper']);
  });
  it('422 validation_failed for empty guidance or unknown keys', async () => {
    const { deps, app } = await setup();
    for (const payload of [{ guidance: '' }, { guidance: 'x'.repeat(4001) }, { other: 1 }]) {
      expect((await app.inject({ method: 'POST', url: '/v1/tasks/r-4kx9m2.t1/retry', payload })).statusCode).toBe(422);
    }
    expect(deps.engine.calls).toEqual([]);
  });
  it('409 conflict_state with current_state when the task is not needs_you', async () => {
    const { deps, app } = await setup('building');
    deps.engine.results.retryTask = { ok: false, code: 'conflict_state', message: 'Task is not needs_you.' };
    const res = await app.inject({ method: 'POST', url: '/v1/tasks/r-4kx9m2.t1/retry' });
    expect(res.statusCode).toBe(409);
    expect(res.json()).toMatchObject({ code: 'conflict_state', current_state: 'building' });
  });
  it('409 budget_exhausted when the engine message starts with budget_exhausted', async () => {
    const { deps, app } = await setup();
    deps.engine.results.retryTask = { ok: false, code: 'conflict_state', message: 'budget_exhausted: resume the run to add sessions' };
    const res = await app.inject({ method: 'POST', url: '/v1/tasks/r-4kx9m2.t1/retry' });
    expect(res.statusCode).toBe(409);
    expect(res.json().code).toBe('budget_exhausted');
  });
});

describe('POST /v1/tasks/:taskId/skip', () => {
  it('calls engine.skipTask and returns the fresh task', async () => {
    const { db, deps, app } = await setup('ready');
    deps.engine.results.skipTask = () => { db.state.tasks[0].state = 'skipped'; return { ok: true }; };
    const res = await app.inject({ method: 'POST', url: '/v1/tasks/r-4kx9m2.t1/skip' });
    expect(res.statusCode).toBe(200);
    expect(res.json().state).toBe('skipped');
    expect(deps.engine.calls).toEqual([{ method: 'skipTask', args: ['r-4kx9m2.t1'] }]);
  });
  it('404 for an unknown task without calling the engine; 409 when refused', async () => {
    const { deps, app } = await setup('merged');
    expect((await app.inject({ method: 'POST', url: '/v1/tasks/r-4kx9m2.t8/skip' })).statusCode).toBe(404);
    expect(deps.engine.calls).toEqual([]);
    deps.engine.results.skipTask = { ok: false, code: 'conflict_state', message: 'Task is merged.' };
    expect((await app.inject({ method: 'POST', url: '/v1/tasks/r-4kx9m2.t1/skip' })).statusCode).toBe(409);
  });
});
