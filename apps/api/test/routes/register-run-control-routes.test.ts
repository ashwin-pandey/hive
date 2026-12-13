import { describe, it, expect } from 'vitest';
import { registerRunControlRoutes } from '../../src/routes/register-run-control-routes';
import { makeDeps } from '../helpers/make-deps';
import { createFakeDb } from '../helpers/fake-db';
import { makeRouteApp } from '../helpers/route-app';
import { makeRun } from '../helpers/rows';

async function setup() {
  const db = createFakeDb({ runs: [makeRun({ state: 'running' })] });
  const deps = makeDeps({ db });
  return { deps, db, app: await makeRouteApp(deps, registerRunControlRoutes) };
}

describe('run controls', () => {
  it.each([['pause', 'pauseRun', 'paused'], ['resume', 'resumeRun', 'running'], ['cancel', 'cancelRun', 'cancelled']])(
    'POST /v1/runs/:id/%s calls engine.%s and returns the fresh run view', async (path, method, newState) => {
      const { deps, db, app } = await setup();
      deps.engine.results[method] = () => { db.state.runs[0].state = newState; return { ok: true }; };
      const res = await app.inject({ method: 'POST', url: `/v1/runs/r-4kx9m2/${path}` });
      expect(res.statusCode).toBe(200);
      expect(res.json().state).toBe(newState);
      expect(deps.engine.calls).toEqual([{ method, args: ['r-4kx9m2'] }]);
    });
  it('409 conflict_state with current_state when the engine refuses', async () => {
    const { deps, app } = await setup();
    deps.engine.results.pauseRun = { ok: false, code: 'conflict_state', message: 'Run is not running.' };
    const res = await app.inject({ method: 'POST', url: '/v1/runs/r-4kx9m2/pause' });
    expect(res.statusCode).toBe(409);
    expect(res.json()).toMatchObject({ code: 'conflict_state', detail: 'Run is not running.', current_state: 'running' });
  });
  it('404 not_found for an unknown run without calling the engine; 422 for a malformed id', async () => {
    const { deps, app } = await setup();
    const res = await app.inject({ method: 'POST', url: '/v1/runs/r-zzzzzz/cancel' });
    expect(res.statusCode).toBe(404);
    expect(deps.engine.calls).toEqual([]);
    expect((await app.inject({ method: 'POST', url: '/v1/runs/bad/cancel' })).statusCode).toBe(422);
  });
});
