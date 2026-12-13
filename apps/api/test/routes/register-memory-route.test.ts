import { describe, it, expect } from 'vitest';
import { registerMemoryRoute } from '../../src/routes/register-memory-route';
import { makeDeps } from '../helpers/make-deps';
import { createFakeDb } from '../helpers/fake-db';
import { makeRouteApp } from '../helpers/route-app';
import { makeRun, NOW } from '../helpers/rows';

const notes = (n: number) => Array.from({ length: n }, (_, i) => ({ seq: i + 1, session_id: 's_p1a2b3cd', task_id: null, text: `note ${i + 1}`, created_at: NOW }));
async function setup(count: number, memoryLastN = 20) {
  const db = createFakeDb({ runs: [makeRun()] });
  db.state.settings.memory_last_n = memoryLastN;
  const deps = makeDeps({ db });
  deps.engine.results.listMemoryNotes = notes(count);
  return { deps, app: await makeRouteApp(deps, registerMemoryRoute) };
}

describe('GET /v1/runs/:runId/memory', () => {
  it('returns the notes seq ascending with ISO created_at in the page envelope', async () => {
    const { deps, app } = await setup(3);
    const res = await app.inject({ url: '/v1/runs/r-4kx9m2/memory' });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.items.map((n: any) => n.seq)).toEqual([1, 2, 3]);
    expect(body.items[0]).toEqual({ seq: 1, session_id: 's_p1a2b3cd', task_id: null, text: 'note 1', created_at: '2026-12-13T09:15:30.000Z' });
    expect([body.total, body.limit, body.offset]).toEqual([3, 50, 0]);
    expect(deps.engine.calls).toEqual([{ method: 'listMemoryNotes', args: ['r-4kx9m2'] }]);
  });
  it('keeps only the last memory_last_n notes (setting) before paging', async () => {
    const { app } = await setup(5, 2);
    const body = (await app.inject({ url: '/v1/runs/r-4kx9m2/memory' })).json();
    expect(body.items.map((n: any) => n.seq)).toEqual([4, 5]);
    expect(body.total).toBe(2);
  });
  it('pages with limit and offset', async () => {
    const { app } = await setup(5, 20);
    const body = (await app.inject({ url: '/v1/runs/r-4kx9m2/memory?limit=2&offset=3' })).json();
    expect(body.items.map((n: any) => n.seq)).toEqual([4, 5]);
    expect([body.total, body.limit, body.offset]).toEqual([5, 2, 3]);
  });
  it('404 for an unknown run, 422 for limit 0', async () => {
    const { app } = await setup(1);
    expect((await app.inject({ url: '/v1/runs/r-zzzzzz/memory' })).statusCode).toBe(404);
    expect((await app.inject({ url: '/v1/runs/r-4kx9m2/memory?limit=0' })).statusCode).toBe(422);
  });
});
