import { describe, it, expect } from 'vitest';
import { registerSessionRoutes } from '../../src/routes/register-session-routes';
import { makeDeps } from '../helpers/make-deps';
import { createFakeDb } from '../helpers/fake-db';
import { makeRouteApp } from '../helpers/route-app';
import { makeRun, makeSession, NOW } from '../helpers/rows';

async function setup() {
  const db = createFakeDb({
    runs: [makeRun()],
    sessions: [
      makeSession({ id: 's_aaaaaaaa', started_at: NOW - 3000, task_id: 'r-4kx9m2.t1' }),
      makeSession({ id: 's_bbbbbbbb', started_at: NOW - 1000, task_id: 'r-4kx9m2.t2' }),
      makeSession({ id: 's_cccccccc', started_at: NOW - 2000, task_id: 'r-4kx9m2.t1', run_id: 'r-zzzzzz' }),
    ],
  });
  const deps = makeDeps({ db });
  return { deps, app: await makeRouteApp(deps, registerSessionRoutes) };
}

describe('GET /v1/runs/:runId/sessions', () => {
  it('lists the sessions of the run, newest started first', async () => {
    const { app } = await setup();
    const body = (await app.inject({ url: '/v1/runs/r-4kx9m2/sessions' })).json();
    expect(body.items.map((s: any) => s.id)).toEqual(['s_bbbbbbbb', 's_aaaaaaaa']);
    expect(body.items[0].started_at).toBe('2026-12-13T09:15:29.000Z');
    expect(body.items[0].ended_at).toBeNull();
    expect(body.total).toBe(2);
  });
  it('filters by task_id; 422 for a malformed task_id; 404 for an unknown run', async () => {
    const { app } = await setup();
    const body = (await app.inject({ url: '/v1/runs/r-4kx9m2/sessions?task_id=r-4kx9m2.t1' })).json();
    expect(body.items.map((s: any) => s.id)).toEqual(['s_aaaaaaaa']);
    const bad = await app.inject({ url: '/v1/runs/r-4kx9m2/sessions?task_id=zzz' });
    expect(bad.statusCode).toBe(422);
    expect(bad.json().fields[0].field).toBe('task_id');
    expect((await app.inject({ url: '/v1/runs/r-qqqqqq/sessions' })).statusCode).toBe(404);
  });
});

describe('GET /v1/sessions/:sessionId', () => {
  it('returns the session with the log tail from the engine (default 200 lines)', async () => {
    const { deps, app } = await setup();
    deps.engine.results.readSessionLogTail = '{"line":1}\n';
    const res = await app.inject({ url: '/v1/sessions/s_aaaaaaaa' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ id: 's_aaaaaaaa', role: 'builder', log_tail: '{"line":1}\n', started_at: '2026-12-13T09:15:27.000Z' });
    expect(deps.engine.calls).toEqual([{ method: 'readSessionLogTail', args: ['s_aaaaaaaa', 200] }]);
  });
  it('passes tail_lines from the query (1 to 1000)', async () => {
    const { deps, app } = await setup();
    await app.inject({ url: '/v1/sessions/s_aaaaaaaa?tail_lines=1000' });
    expect(deps.engine.calls[0]!.args).toEqual(['s_aaaaaaaa', 1000]);
  });
  it('422 for tail_lines 0, 1001 or text; 404 for an unknown session; 422 for a malformed id', async () => {
    const { app } = await setup();
    for (const v of ['0', '1001', 'abc']) {
      const res = await app.inject({ url: '/v1/sessions/s_aaaaaaaa?tail_lines=' + v });
      expect(res.statusCode).toBe(422);
      expect(res.json().fields[0].field).toBe('tail_lines');
    }
    expect((await app.inject({ url: '/v1/sessions/s_dddddddd' })).statusCode).toBe(404);
    expect((await app.inject({ url: '/v1/sessions/bad' })).statusCode).toBe(422);
  });
});
