import { describe, it, expect } from 'vitest';
import { registerRunReadRoutes } from '../../src/routes/register-run-read-routes';
import { makeDeps } from '../helpers/make-deps';
import { createFakeDb } from '../helpers/fake-db';
import { makeRouteApp } from '../helpers/route-app';
import { makeRun, makeTask, NOW } from '../helpers/rows';

const seedDb = () => createFakeDb({
  runs: [
    makeRun({ id: 'r-aaaaaa', created_at: NOW - 3000, state: 'done' }),
    makeRun({ id: 'r-bbbbbb', created_at: NOW - 2000, state: 'running' }),
    makeRun({ id: 'r-cccccc', created_at: NOW - 1000, state: 'running' }),
  ],
  tasks: [makeTask({ id: 'r-cccccc.t1', run_id: 'r-cccccc', state: 'merged' })],
});

describe('GET /v1/runs', () => {
  it('lists runs newest first as run views in the page envelope', async () => {
    const app = await makeRouteApp(makeDeps({ db: seedDb() }), registerRunReadRoutes);
    const res = await app.inject({ url: '/v1/runs' });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.items.map((r: { id: string }) => r.id)).toEqual(['r-cccccc', 'r-bbbbbb', 'r-aaaaaa']);
    expect([body.total, body.limit, body.offset]).toEqual([3, 50, 0]);
    expect(body.items[0].task_counts.merged).toBe(1);
    expect(body.items[0].created_at).toBe('2026-12-13T09:15:29.000Z');
    expect('guidance' in body.items[0]).toBe(false);
  });
  it('pages with limit and offset', async () => {
    const app = await makeRouteApp(makeDeps({ db: seedDb() }), registerRunReadRoutes);
    const body = (await app.inject({ url: '/v1/runs?limit=1&offset=1' })).json();
    expect(body.items.map((r: { id: string }) => r.id)).toEqual(['r-bbbbbb']);
    expect([body.total, body.limit, body.offset]).toEqual([3, 1, 1]);
  });
  it('filters by state', async () => {
    const app = await makeRouteApp(makeDeps({ db: seedDb() }), registerRunReadRoutes);
    const body = (await app.inject({ url: '/v1/runs?state=done' })).json();
    expect(body.items.map((r: { id: string }) => r.id)).toEqual(['r-aaaaaa']);
    expect(body.total).toBe(1);
  });
  it('422 validation_failed for limit 201, a bad offset, or an unknown state', async () => {
    const app = await makeRouteApp(makeDeps({ db: seedDb() }), registerRunReadRoutes);
    for (const q of ['limit=201', 'offset=-1', 'state=bogus']) {
      const res = await app.inject({ url: '/v1/runs?' + q });
      expect(res.statusCode).toBe(422);
      expect(res.json().code).toBe('validation_failed');
    }
  });
});

describe('GET /v1/runs/:runId', () => {
  it('returns one run view', async () => {
    const app = await makeRouteApp(makeDeps({ db: seedDb() }), registerRunReadRoutes);
    const res = await app.inject({ url: '/v1/runs/r-bbbbbb' });
    expect(res.statusCode).toBe(200);
    expect(res.json().id).toBe('r-bbbbbb');
    expect(res.json().sessions_used).toBe(0);
  });
  it('404 not_found for an unknown run and 422 for a malformed id', async () => {
    const app = await makeRouteApp(makeDeps({ db: seedDb() }), registerRunReadRoutes);
    expect((await app.inject({ url: '/v1/runs/r-zzzzzz' })).json().code).toBe('not_found');
    expect((await app.inject({ url: '/v1/runs/nope' })).statusCode).toBe(422);
  });
});
