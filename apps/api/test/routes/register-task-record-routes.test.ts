import { describe, it, expect } from 'vitest';
import { registerTaskRecordRoutes } from '../../src/routes/register-task-record-routes';
import { makeDeps } from '../helpers/make-deps';
import { createFakeDb } from '../helpers/fake-db';
import { makeRouteApp } from '../helpers/route-app';
import { makeTask, NOW } from '../helpers/rows';

const check = (id: number, over: Record<string, unknown> = {}) => ({
  id, run_id: 'r-4kx9m2', task_id: 'r-4kx9m2.t1', session_id: 's_p1a2b3cd', attempt: 0, kind: 'scope', check_id: 'scope', label: 'Changed files within scope',
  status: 'pass', exit_code: null, duration_ms: 12, output_tail: '', created_at: NOW, ...over,
});
const finding = (id: number) => ({ id, run_id: 'r-4kx9m2', task_id: 'r-4kx9m2.t1', session_id: 's_p1a2b3cd', severity: 'low', file: 'src/a.ts', line: 3, reason: 'Unused var', created_at: NOW });
const app = () => makeRouteApp(makeDeps({ db: createFakeDb({ tasks: [makeTask()], checks: [check(2), check(1), check(3, { task_id: 'r-4kx9m2.t2' })], findings: [finding(2), finding(1)] }) }), registerTaskRecordRoutes);

describe('GET /v1/tasks/:taskId/checks', () => {
  it('lists the checks of the task by id ascending with ISO timestamps', async () => {
    const res = await (await app()).inject({ url: '/v1/tasks/r-4kx9m2.t1/checks' });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.items.map((c: any) => c.id)).toEqual([1, 2]);
    expect(body.items[0].created_at).toBe('2026-12-13T09:15:30.000Z');
    expect([body.total, body.limit, body.offset]).toEqual([2, 50, 0]);
  });
  it('pages; 422 for limit 201; 404 for an unknown task', async () => {
    const a = await app();
    expect((await a.inject({ url: '/v1/tasks/r-4kx9m2.t1/checks?limit=1&offset=1' })).json().items.map((c: any) => c.id)).toEqual([2]);
    expect((await a.inject({ url: '/v1/tasks/r-4kx9m2.t1/checks?limit=201' })).statusCode).toBe(422);
    expect((await a.inject({ url: '/v1/tasks/r-4kx9m2.t7/checks' })).statusCode).toBe(404);
  });
});

describe('GET /v1/tasks/:taskId/findings', () => {
  it('lists findings by id ascending', async () => {
    const res = await (await app()).inject({ url: '/v1/tasks/r-4kx9m2.t1/findings' });
    expect(res.statusCode).toBe(200);
    expect(res.json().items.map((f: any) => f.id)).toEqual([1, 2]);
    expect(res.json().items[0]).toMatchObject({ severity: 'low', file: 'src/a.ts', line: 3, created_at: '2026-12-13T09:15:30.000Z' });
  });
  it('404 for an unknown task and 422 for a malformed id', async () => {
    const a = await app();
    expect((await a.inject({ url: '/v1/tasks/r-4kx9m2.t7/findings' })).statusCode).toBe(404);
    expect((await a.inject({ url: '/v1/tasks/nope/findings' })).statusCode).toBe(422);
  });
});
