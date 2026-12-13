import { describe, it, expect } from 'vitest';
import { registerTaskReadRoutes } from '../../src/routes/register-task-read-routes';
import { makeDeps } from '../helpers/make-deps';
import { createFakeDb } from '../helpers/fake-db';
import { makeRouteApp } from '../helpers/route-app';
import { makeRun, makeTask } from '../helpers/rows';

const db = () => createFakeDb({
  runs: [makeRun()],
  tasks: [
    makeTask({ id: 'r-4kx9m2.t2', n: 2, state: 'building' }),
    makeTask({ id: 'r-4kx9m2.t1', n: 1, state: 'merged' }),
    makeTask({ id: 'r-4kx9m2.t3', n: 3, state: 'blocked' }),
  ],
  taskDeps: [{ task_id: 'r-4kx9m2.t2', depends_on: 'r-4kx9m2.t1' }, { task_id: 'r-4kx9m2.t3', depends_on: 'r-4kx9m2.t2' }],
});
const app = () => makeRouteApp(makeDeps({ db: db() }), registerTaskReadRoutes);

describe('GET /v1/runs/:runId/tasks', () => {
  it('lists tasks by n ascending with deps and parsed contracts', async () => {
    const res = await (await app()).inject({ url: '/v1/runs/r-4kx9m2/tasks' });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.items.map((t: any) => t.id)).toEqual(['r-4kx9m2.t1', 'r-4kx9m2.t2', 'r-4kx9m2.t3']);
    expect(body.items.map((t: any) => t.deps)).toEqual([[], ['r-4kx9m2.t1'], ['r-4kx9m2.t2']]);
    expect(body.items[0].contract.scope.allow).toEqual(['src/a/**']);
    expect([body.total, body.limit, body.offset]).toEqual([3, 50, 0]);
    expect('guidance' in body.items[0]).toBe(false);
  });
  it('pages, and rejects limit 0', async () => {
    const a = await app();
    const body = (await a.inject({ url: '/v1/runs/r-4kx9m2/tasks?limit=1&offset=2' })).json();
    expect(body.items.map((t: any) => t.n)).toEqual([3]);
    expect((await a.inject({ url: '/v1/runs/r-4kx9m2/tasks?limit=0' })).statusCode).toBe(422);
  });
  it('404 for an unknown run', async () => {
    expect((await (await app()).inject({ url: '/v1/runs/r-zzzzzz/tasks' })).json().code).toBe('not_found');
  });
});

describe('GET /v1/tasks/:taskId', () => {
  it('returns one task view', async () => {
    const res = await (await app()).inject({ url: '/v1/tasks/r-4kx9m2.t2' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ id: 'r-4kx9m2.t2', state: 'building', deps: ['r-4kx9m2.t1'] });
  });
  it('404 for an unknown task, 422 for a malformed id', async () => {
    const a = await app();
    expect((await a.inject({ url: '/v1/tasks/r-4kx9m2.t9' })).statusCode).toBe(404);
    expect((await a.inject({ url: '/v1/tasks/bogus' })).statusCode).toBe(422);
  });
});
